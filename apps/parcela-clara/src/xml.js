// Lector XML pequeño y estricto, sin DTD, copiado de Paridad Local. Script clásico: file:// y require() en Node.
// Sin recursión y sin expresiones regulares con vuelta atrás: el coste es lineal respecto al fichero.
(function (root) {
  'use strict';
  const { t } = typeof module !== 'undefined' ? require('./i18n.js') : root.Parcela;

  const MAX_DEPTH = 64;
  // Retenidos en memoria; lo que consume quien llama no cuenta. Un libro con 60.000 estilos ronda 360.000 y 900.000.
  const MAX_ELEMENTS = 500000;
  const MAX_RETAINED_ATTRIBUTES = 2000000;
  const MAX_ATTRIBUTES = 100;

  class XmlError extends Error {
    constructor(message, line) {
      const text = line ? t`Línea ${line}: ${message}` : message;
      super(String(text));
      this.name = 'XmlError';
      this.text = text;
    }
  }

  const clip = (s) => (s.length > 40 ? `${s.slice(0, 40)}…` : s);

  function lineAt(text, position) {
    let line = 1;
    for (let i = text.indexOf('\n'); i !== -1 && i < position; i = text.indexOf('\n', i + 1)) line++;
    return line;
  }

  const INVALID_CHAR = /[^\t\n\r\x20-퟿-�\u{10000}-\u{10FFFF}]/u;
  // Nombres de XML 1.0 (5.ª ed.); «:» solo separa prefijo y nombre local.
  const NAME_START = 'A-Z_a-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D'
    + '\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD\\u{10000}-\\u{EFFFF}';
  const LOCAL = `[${NAME_START}][${NAME_START}\\-.0-9\\u00B7\\u0300-\\u036F\\u203F-\\u2040]*`;
  const NAME = new RegExp(`^${LOCAL}(?::${LOCAL})?$`, 'u');
  // Declaración XML completa: version, y opcionalmente encoding y standalone, en ese orden y entrecomillados.
  const DECLARATION = /<\?xml[ \t\n]+version[ \t\n]*=[ \t\n]*(?:"1\.[0-9]+"|'1\.[0-9]+')(?:[ \t\n]+encoding[ \t\n]*=[ \t\n]*(?:"[A-Za-z][A-Za-z0-9._-]*"|'[A-Za-z][A-Za-z0-9._-]*'))?(?:[ \t\n]+standalone[ \t\n]*=[ \t\n]*(?:"(?:yes|no)"|'(?:yes|no)'))?[ \t\n]*\?>/y;
  const NAMED = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

  // Devuelve el elemento raíz: { name, uri, attrs, children, text }.
  // Si «consume(nodo, padre, profundidad)» devuelve true al cerrarse un elemento, se retira del árbol.
  function parseXml(source, consume) {
    const text = source.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
    let pos = 0;
    const fail = (message, at = pos) => { throw new XmlError(message, lineAt(text, at)); };

    const invalid = INVALID_CHAR.exec(text);
    if (invalid) fail(t`Carácter no permitido en XML.`, invalid.index);

    function decodeEntities(raw, at) {
      let amp = raw.indexOf('&');
      if (amp === -1) return raw;
      let out = '';
      let done = 0;
      while (amp !== -1) {
        const end = raw.indexOf(';', amp + 1);
        if (end === -1) fail(t`«&» sin escapar o entidad sin cerrar.`, at + amp);
        const ref = raw.slice(amp + 1, end);
        let char = Object.hasOwn(NAMED, ref) ? NAMED[ref] : null;
        if (char === null && /^#(x[0-9A-Fa-f]+|[0-9]+)$/.test(ref)) {
          const code = ref[1] === 'x' ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
          if (code <= 0x10ffff && !INVALID_CHAR.test(String.fromCodePoint(code))) char = String.fromCodePoint(code);
        }
        if (char === null) fail(t`Entidad no admitida: «&${clip(ref)};».`, at + amp);
        out += raw.slice(done, amp) + char;
        done = end + 1;
        amp = raw.indexOf('&', done);
      }
      return out + raw.slice(done);
    }

    const SPACE = /[ \t\n]*/y;
    const TOKEN = /[^ \t\n/>=<'"&?]*/y;
    const skipSpace = () => {
      SPACE.lastIndex = pos;
      SPACE.exec(text);
      const moved = SPACE.lastIndex > pos;
      pos = SPACE.lastIndex;
      return moved;
    };
    const readName = () => {
      TOKEN.lastIndex = pos;
      const name = TOKEN.exec(text)[0];
      if (!NAME.test(name)) fail(t`Nombre de elemento o atributo no válido.`);
      pos += name.length;
      return name;
    };
    // Posición del cierre; avanza pos justo detrás.
    const skipTo = (end, from, message) => {
      const at = text.indexOf(end, from);
      if (at === -1) fail(message);
      pos = at + end.length;
      return at;
    };

    const stack = [];
    let rootNode = null;
    let elements = 0;
    let totalAttributes = 0;

    // Al cerrarse es siempre el último hijo de su padre.
    function close({ node, mark }) {
      const parent = stack[stack.length - 1];
      if (consume && parent && consume(node, parent.node, stack.length)) {
        parent.node.children.pop();
        [elements, totalAttributes] = mark;
      }
    }

    function readElement() {
      pos++;
      const raw = readName();
      const attributes = new Map();
      let selfClosing = false;
      for (;;) {
        const spaced = skipSpace();
        if (text[pos] === '>') { pos++; break; }
        if (text.startsWith('/>', pos)) { pos += 2; selfClosing = true; break; }
        if (pos >= text.length) fail(t`Etiqueta <${clip(raw)}> sin cerrar.`);
        if (!spaced) fail(t`Etiqueta <${clip(raw)}> mal formada.`);
        const name = readName();
        skipSpace();
        if (text[pos] !== '=') fail(t`El atributo «${clip(name)}» no tiene valor.`);
        pos++;
        skipSpace();
        const quote = text[pos];
        if (quote !== '"' && quote !== "'") fail(t`El valor del atributo «${clip(name)}» debe ir entre comillas.`);
        const from = pos + 1;
        const end = skipTo(quote, from, t`Valor del atributo «${clip(name)}» sin cerrar.`);
        const value = text.slice(from, end);
        if (value.includes('<')) fail(t`«<» no permitido dentro de un atributo.`, from);
        if (attributes.has(name)) fail(t`Atributo «${clip(name)}» repetido.`, from);
        attributes.set(name, decodeEntities(value, from));
        if (attributes.size > MAX_ATTRIBUTES) fail(t`Demasiados atributos en un elemento.`);
      }

      const parent = stack[stack.length - 1];
      let scope = parent ? parent.scope : Object.assign(Object.create(null), { xml: 'http://www.w3.org/XML/1998/namespace' });
      // La cadena de prototipos hereda los espacios de nombres sin copiarlos.
      const declares = (name) => name === 'xmlns' || name.startsWith('xmlns:');
      if ([...attributes.keys()].some(declares)) scope = Object.create(scope);
      for (const [name, value] of attributes) {
        if (declares(name)) scope[name.slice(6)] = value; // «xmlns» queda con la clave vacía
      }
      const attrs = Object.create(null);
      const expanded = new Set();
      for (const [name, value] of attributes) {
        if (declares(name)) continue;
        const colon = name.indexOf(':');
        if (colon === -1) { attrs[name] = value; continue; }
        const uri = scope[name.slice(0, colon)];
        if (!uri) fail(t`Prefijo «${clip(name.slice(0, colon))}» sin declarar.`);
        // Dos prefijos del mismo espacio de nombres no permiten repetir un atributo.
        const key = `${name.slice(colon + 1)} ${uri}`; // el nombre local no puede contener espacios
        if (expanded.has(key)) fail(t`Atributo «${clip(name)}» repetido con otro prefijo.`);
        expanded.add(key);
        attrs[name] = value;
      }
      const colon = raw.indexOf(':');
      const prefix = colon === -1 ? '' : raw.slice(0, colon);
      if (prefix && !scope[prefix]) fail(t`Prefijo «${clip(prefix)}» sin declarar.`);
      const node = { name: raw.slice(colon + 1), uri: scope[prefix] || '', attrs, children: [], text: '' };

      const mark = [elements, totalAttributes];
      totalAttributes += attributes.size;
      if (++elements > MAX_ELEMENTS || totalAttributes > MAX_RETAINED_ATTRIBUTES) fail(t`El fichero tiene demasiados elementos o atributos.`);
      if (parent) parent.node.children.push(node);
      else if (rootNode) fail(t`Hay más de un elemento raíz.`);
      else rootNode = node;
      if (selfClosing) close({ node, mark });
      else {
        if (stack.length >= MAX_DEPTH) fail(t`Anidamiento excesivo (más de ${MAX_DEPTH} niveles).`);
        stack.push({ raw, node, scope, mark });
      }
    }

    if (/^<\?xml[ \t\n?]/.test(text)) {
      DECLARATION.lastIndex = 0;
      if (!DECLARATION.test(text)) fail(t`Declaración XML mal formada.`);
      pos = DECLARATION.lastIndex;
    }

    while (pos < text.length) {
      const top = stack[stack.length - 1];
      if (text[pos] !== '<') {
        let end = text.indexOf('<', pos);
        if (end === -1) end = text.length;
        const raw = text.slice(pos, end);
        if (top) {
          const bad = raw.indexOf(']]>');
          if (bad !== -1) fail(t`«]]>» no permitido en el texto.`, pos + bad);
          top.node.text += decodeEntities(raw, pos);
        } else if (/[^ \t\n]/.test(raw)) fail(t`Hay texto fuera del elemento raíz.`);
        pos = end;
      } else if (text.startsWith('<!--', pos)) {
        const from = pos + 4;
        const end = skipTo('-->', from, t`Comentario sin cerrar.`);
        const body = text.slice(from, end);
        if (body.includes('--') || body.endsWith('-')) fail(t`«--» no permitido dentro de un comentario.`, from);
      } else if (text.startsWith('<![CDATA[', pos)) {
        if (!top) fail(t`CDATA fuera del elemento raíz.`);
        const from = pos + 9;
        const end = skipTo(']]>', from, t`Sección CDATA sin cerrar.`);
        top.node.text += text.slice(from, end);
      } else if (text.startsWith('<!', pos)) {
        fail(t`DOCTYPE y declaraciones DTD no admitidos (pueden definir entidades externas).`);
      } else if (text.startsWith('<?', pos)) {
        const start = pos;
        pos += 2;
        if (readName().toLowerCase() === 'xml') fail(t`La declaración XML solo puede ir al principio.`, start);
        if (!text.startsWith('?>', pos) && !skipSpace()) fail(t`Instrucción de proceso mal formada.`);
        skipTo('?>', pos, t`Instrucción de proceso sin cerrar.`);
      } else if (text[pos + 1] === '/') {
        pos += 2;
        const name = readName();
        skipSpace();
        if (text[pos] !== '>') fail(t`Etiqueta de cierre mal formada.`);
        pos++;
        if (!top) fail(t`Cierre </${clip(name)}> sin apertura.`);
        if (top.raw !== name) fail(t`Se cierra </${clip(name)}> pero está abierto <${clip(top.raw)}>.`);
        close(stack.pop());
      } else readElement();
    }
    if (stack.length) fail(t`El fichero termina sin cerrar <${clip(stack[stack.length - 1].raw)}>.`);
    if (!rootNode) fail(t`El fichero no contiene ningún elemento XML.`);
    return rootNode;
  }

  const api = { parseXml, XmlError };
  root.Parcela = Object.assign(root.Parcela || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
