// Screens are functions that describe what should be on the page. `render` changes only what is
// different, so focus, scrolling and what is being typed survive.

/**
 * Describes an element. `props` are its attributes, except for `value`, `checked` and handlers like
 * `onclick`, which are properties. Children are texts, elements and lists of them.
 *
 * Something that isn't always there should be `condition && h(...)`, which keeps its place, so that the
 * elements after it stay the same ones. The items of a list need a `key` for that.
 */
export const h = (tag, props = null, ...children) => ({ tag, props: props ?? {}, children: children.flat(Infinity) });

const isElement = (child) => typeof child === "object" && child !== null;
const textOf = (child) => (child === null || child === undefined || child === false ? "" : String(child));

/** What was last drawn on an element. */
const drawn = new WeakMap();
const keyOf = (node) => drawn.get(node)?.key;

/** Makes `children` the content of `parent`. */
export function render(parent, children) {
  const wanted = children.flat(Infinity);
  const old = [...parent.childNodes];
  const byKey = new Map(old.filter((it) => keyOf(it) !== undefined).map((it) => [keyOf(it), it]));
  const inOrder = old.filter((it) => keyOf(it) === undefined);

  const nodes = wanted.map((child) => {
    const node = isElement(child) && child.props.key !== undefined ? byKey.get(child.props.key) : inOrder.shift();
    return node && canShow(node, child) ? node : create(child, parent);
  });
  // First, so that nothing that stays has to move, which would take the focus away from it.
  const kept = new Set(nodes);
  for (const node of old) if (!kept.has(node)) remove(node);

  nodes.forEach((node, i) => {
    if (parent.childNodes[i] !== node) parent.insertBefore(node, parent.childNodes[i] ?? null);
    update(node, wanted[i]);
  });
}

const canShow = (node, child) => (isElement(child) ? node.localName === child.tag : node.nodeType === Node.TEXT_NODE);

function create(child, parent) {
  if (!isElement(child)) return document.createTextNode("");
  const namespace = child.tag === "svg" ? "http://www.w3.org/2000/svg" : parent.namespaceURI;
  return document.createElementNS(namespace, child.tag);
}

function remove(node) {
  if (node.localName === "dialog") node.close(); // Gives the focus back to what opened it.
  node.remove();
}

function update(node, child) {
  if (!isElement(child)) {
    if (node.data !== textOf(child)) node.data = textOf(child);
    return;
  }
  render(node, child.children); // Before the value of a menu, which has to be one of its options.
  const { props } = child;
  const before = drawn.get(node) ?? {};
  for (const name of new Set([...Object.keys(before), ...Object.keys(props)])) {
    const value = props[name];
    if (name === "value" || name === "checked") {
      // Compared with what the user has made of it. Setting the same text again would move the caret.
      if (node[name] !== value) node[name] = value;
    } else if (value !== before[name] && name !== "key") {
      // The browser would take a returned false as "cancel this", even for a letter that is being typed.
      if (name.startsWith("on")) node[name] = value ? (event) => { value(event); } : null;
      else setAttribute(node, name, value);
    }
  }
  drawn.set(node, props);
}

function setAttribute(node, name, value) {
  const isState = name.startsWith("aria-"); // Where "false" says something else than nothing.
  if (value === null || value === undefined || (value === false && !isState)) node.removeAttribute(name);
  else node.setAttribute(name, value === true && !isState ? "" : value);
}
