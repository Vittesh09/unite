/** One stack of things the back button can close, newest first. */
const stack: { close: () => void }[] = [];

/** Register an open layer. Call the returned function when it closes for any other reason. */
export function pushBack(close: () => void): () => void {
  const entry = { close };
  stack.push(entry);
  return () => {
    const index = stack.indexOf(entry);
    if (index >= 0) stack.splice(index, 1);
  };
}

export function goBack(): boolean {
  const entry = stack.pop();
  entry?.close();
  return !!entry;
}
