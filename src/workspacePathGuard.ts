type PathStat = { type: number };

type PathOperations<T> = {
  joinPath: (base: T, segment: string) => T;
  stat: (uri: T) => PromiseLike<PathStat>;
  isNotFound: (error: unknown) => boolean;
  isSymbolicLink: (stat: PathStat) => boolean;
  isDirectory: (stat: PathStat) => boolean;
};

export async function assertPathHasNoSymlinks<T>(
  root: T,
  relPath: string,
  operations: PathOperations<T>,
): Promise<void> {
  const segments = relPath.split(/[\\/]+/);
  if (!segments.length || segments.some((segment) => !segment || segment === "." || segment === "..")) {
    throw new Error(`Invalid workspace-relative path: ${relPath}`);
  }

  let current = root;
  for (const [index, segment] of segments.entries()) {
    current = operations.joinPath(current, segment);
    let stat: PathStat;
    try {
      stat = await operations.stat(current);
    } catch (error) {
      if (operations.isNotFound(error)) return;
      throw error;
    }

    if (operations.isSymbolicLink(stat)) {
      throw new Error(`${relPath} contains a symbolic link. Replace it with a regular file or directory first.`);
    }
    if (index < segments.length - 1 && !operations.isDirectory(stat)) {
      throw new Error(`${segment} in ${relPath} is not a directory.`);
    }
  }
}
