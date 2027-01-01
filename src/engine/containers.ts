class InvalidContainerError extends TypeError {}
class InvalidContainerLengthError extends RangeError {}

export interface CapturedObjectGraph {
  readonly nodes: readonly {
    readonly object: object;
    readonly properties: ReadonlyMap<
      PropertyKey,
      PropertyDescriptor & { value: unknown }
    >;
  }[];
}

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

export function sameCapturedProperties(
  first: ReadonlyMap<PropertyKey, unknown>,
  second: ReadonlyMap<PropertyKey, unknown>,
): boolean {
  if (first.size !== second.size) {
    return false;
  }

  for (const [key, value] of first) {
    if (!second.has(key) || !Object.is(second.get(key), value)) {
      return false;
    }
  }
  return true;
}

/** Captures an engine-owned graph for later checks without trusting replacements. */
export function captureObjectGraph(root: object): CapturedObjectGraph {
  const visited = new WeakSet<object>();
  const nodes: Array<{
    object: object;
    properties: Map<PropertyKey, PropertyDescriptor & { value: unknown }>;
  }> = [];

  const visit = (value: object): void => {
    if (visited.has(value)) {
      return;
    }
    visited.add(value);

    const properties = new Map<
      PropertyKey,
      PropertyDescriptor & { value: unknown }
    >();
    for (const key of Reflect.ownKeys(value)) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!isDataProperty(descriptor)) {
        throw new TypeError("Registered state contains a non-data property");
      }
      properties.set(key, descriptor);
    }
    nodes.push({ object: value, properties });

    for (const descriptor of properties.values()) {
      if (typeof descriptor.value === "object" && descriptor.value !== null) {
        visit(descriptor.value);
      }
    }
  };

  visit(root);
  return { nodes };
}

export function matchesCapturedObjectGraph(
  snapshot: CapturedObjectGraph,
): boolean {
  for (const node of snapshot.nodes) {
    const keys = Reflect.ownKeys(node.object);
    if (keys.length !== node.properties.size) {
      return false;
    }

    for (const key of keys) {
      const expected = node.properties.get(key);
      const actual = Object.getOwnPropertyDescriptor(node.object, key);
      if (
        !expected ||
        !isDataProperty(actual) ||
        !Object.is(actual.value, expected.value) ||
        actual.enumerable !== expected.enumerable ||
        actual.configurable !== expected.configurable ||
        actual.writable !== expected.writable
      ) {
        return false;
      }
    }
  }
  return true;
}
