/* Small viewer for the design files in this folder. Reference only, don't port it.
 *
 * Each screen is a <template> plus one Component class:
 *   {{ name }}            value or handler returned by Component.renderVals()
 *   <sc-if value>         renders its children when the value is true
 *   <sc-for list as="x">  repeats its children for every item
 * renderVals() holds the calculations and the wording rules worth porting.
 */
class DCLogic {
  constructor(props) { this.props = props; this.state = {}; }
  setState(patch) { Object.assign(this.state, patch); window.__draw(); }
}

(() => {
  const ONE = /^\s*\{\{([^}]*)\}\}\s*$/, ANY = /\{\{([^}]*)\}\}/g;
  const read = (path, scope) => {
    const p = path.trim();
    if (p === "true") return true;
    if (p === "false") return false;
    return p.split(".").reduce((o, k) => (o == null ? o : o[k]), scope);
  };
  const fill = (text, scope) => text.replace(ANY, (_, p) => read(p, scope) ?? "");

  // template node -> list of plain descriptions of what to show
  const expand = (node, scope, out) => {
    if (node.nodeType === 3) return void out.push({ text: fill(node.data, scope) });
    if (node.nodeType !== 1) return;
    const tag = node.localName;
    if (tag === "sc-if") {
      if (read(node.getAttribute("value").match(ONE)[1], scope)) node.childNodes.forEach(k => expand(k, scope, out));
      return;
    }
    if (tag === "sc-for") {
      const list = read(node.getAttribute("list").match(ONE)[1], scope) || [];
      list.forEach(item => node.childNodes.forEach(k => expand(k, { ...scope, [node.getAttribute("as")]: item }, out)));
      return;
    }
    const v = { tag, ns: node.namespaceURI, attrs: {}, on: {}, kids: [] };
    for (const { name, value } of node.attributes) {
      const hole = value.match(ONE);
      if (!hole) { v.attrs[name] = fill(value, scope); continue; }
      const got = read(hole[1], scope);
      if (name.startsWith("on")) v.on[name === "onchange" && tag === "input" ? "input" : name.slice(2)] = got;
      else if (name === "value") v.value = got;
      else if (name === "checked") v.checked = !!got;
      else if (got === true) v.attrs[name] = "";
      else if (got !== false && got != null) v.attrs[name] = got;
    }
    node.childNodes.forEach(k => expand(k, scope, v.kids));
    out.push(v);
  };

  // update the page in place, so typing keeps focus and sliders keep dragging
  const make = v => {
    if (v.text !== undefined) return document.createTextNode(v.text);
    const el = document.createElementNS(v.ns, v.tag);
    el.__on = {};
    return el;
  };
  const sync = (parent, list) => {
    list.forEach((v, i) => {
      let el = parent.childNodes[i];
      const same = el && (v.text !== undefined ? el.nodeType === 3 : el.nodeType === 1 && el.localName === v.tag);
      if (!same) { const n = make(v); el ? parent.replaceChild(n, el) : parent.appendChild(n); el = n; }
      if (v.text !== undefined) { if (el.data !== v.text) el.data = v.text; return; }
      for (const a of [...el.attributes]) if (!(a.name in v.attrs)) el.removeAttribute(a.name);
      for (const k in v.attrs) if (el.getAttribute(k) !== String(v.attrs[k])) el.setAttribute(k, v.attrs[k]);
      for (const k in v.on) if (!(k in el.__on)) el.addEventListener(k, e => el.__on[k]?.(e));
      el.__on = Object.fromEntries(Object.keys({ ...el.__on, ...v.on }).map(k => [k, v.on[k]]));
      sync(el, v.kids);
      if (v.checked !== undefined && el.checked !== v.checked) el.checked = v.checked;
      if (v.value !== undefined && el.value !== String(v.value)) el.value = v.value;
    });
    while (parent.childNodes.length > list.length) parent.removeChild(parent.lastChild);
  };

  window.preview = Component => {
    const c = new Component({});
    const tpl = document.getElementById("screen").content, root = document.getElementById("root");
    window.__draw = () => {
      const scope = c.renderVals(), out = [];
      tpl.childNodes.forEach(n => expand(n, scope, out));
      sync(root, out);
    };
    window.__draw();
    root.addEventListener("click", e => { if (e.target.closest('a[href="#"]')) e.preventDefault(); });
  };
})();
