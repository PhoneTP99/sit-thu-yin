class InvalidContainerError extends TypeError {}
class InvalidContainerLengthError extends RangeError {}

function isDataProperty(
  descriptor: PropertyDescriptor | undefined,
): descriptor is PropertyDescriptor & { value: unknown } {
  return (
    descriptor !== undefined &&
    Object.prototype.hasOwnProperty.call(descriptor, "value") &&
    !Object.prototype.hasOwnProperty.call(descriptor, "get") &&
    !Object.prototype.hasOwnProperty.call(descriptor, "set")
  );
}

function inspectSafely<T>(label: string, inspect: () => T): T {
  try {
    return inspect();
  } catch {
    throw new InvalidContainerError(
      `${label} could not be safely inspected`,
    );
  }
}

function isArraySafely(value: unknown, label: string): value is unknown[] {
  return inspectSafely(label, () => Array.isArray(value));
}

/**
 * Returns a validated dense snapshot of an ordinary array.
 * Proxy reflection can invoke user traps; failures reject the snapshot, but
 * trap side effects cannot be prevented.
 */
export function copyDenseArray(
  value: unknown,
  expectedLength: number | null,
  maximumLength: number,
  label: string,
  lengthMismatch: "type" | "range" = "type",
): unknown[] {
  if (
    !isArraySafely(value, label) ||
    inspectSafely(label, () => Object.getPrototypeOf(value)) !== Array.prototype
  ) {
    throw new InvalidContainerError(`${label} must be an ordinary array`);
  }

  const lengthDescriptor = inspectSafely(label, () =>
    Object.getOwnPropertyDescriptor(value, "length"),
  );
  if (
    !isDataProperty(lengthDescriptor) ||
    lengthDescriptor.enumerable !== false ||
    lengthDescriptor.configurable !== false
  ) {
    throw new InvalidContainerError(`${label} has an invalid length`);
  }

  const length = lengthDescriptor.value;
  if (!Number.isSafeInteger(length) || length < 0) {
    throw new InvalidContainerError(`${label} has an invalid length`);
  }
  if (expectedLength !== null && length !== expectedLength) {
    if (lengthMismatch === "range") {
      throw new InvalidContainerLengthError(
        `${label} has an invalid number of entries`,
      );
    }
    throw new InvalidContainerError(`${label} has an invalid length`);
  }
  if (length > maximumLength) {
    throw new InvalidContainerError(`${label} is too large`);
  }

  const keys = inspectSafely(label, () => Reflect.ownKeys(value));
  if (keys.length !== length + 1) {
    throw new InvalidContainerError(
      `${label} has missing or unexpected properties`,
    );
  }

  const expectedKeys = new Set<PropertyKey>(["length"]);
  for (let index = 0; index < length; index += 1) {
    expectedKeys.add(String(index));
  }
  for (const key of keys) {
    if (!expectedKeys.has(key)) {
      throw new InvalidContainerError(
        `${label} has missing or unexpected properties`,
      );
    }
  }

  const snapshot: unknown[] = [];
  for (let index = 0; index < length; index += 1) {
    const descriptor = inspectSafely(label, () =>
      Object.getOwnPropertyDescriptor(value, String(index)),
    );
    if (!isDataProperty(descriptor) || descriptor.enumerable !== true) {
      throw new InvalidContainerError(
        `${label} index ${index} must be an own data property`,
      );
    }
    snapshot.push(descriptor.value);
  }
  return snapshot;
}
