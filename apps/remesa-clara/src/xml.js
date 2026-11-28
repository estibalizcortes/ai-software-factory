// Lector XML pequeño y estricto, sin DTD. Script clásico: funciona con file:// y con require() en Node.
// Sin recursión y sin expresiones regulares con vuelta atrás: el coste es lineal respecto al fichero.
(function (root) {
  'use strict';

  const MAX_BYTES = 20 * 1024 * 1024;
  const MAX_DEPTH = 64; // un pain real no pasa de unos 12 niveles
  const MAX_ELEMENTS = 1500000; // acota la memoria; unas 40 000 operaciones habituales
  const MAX_ATTRIBUTES = 100;

  class XmlError extends Error {
    constructor(message, line) {
      super(line ? `Línea ${line}: ${message}` : message);
      this.name = 'XmlError';
      this.line = line || 0;
    }
  }

  const clip = (s) => (s.length > 40 ? `${s.slice(0, 40)}…` : s);

  function lineAt(text, position) {
    let line = 1;
    for (let i = text.indexOf('\n'); i !== -1 && i < position; i = text.indexOf('\n', i + 1)) line++;
    return line;
  }

  function decodeXml(bytes) {
    if (bytes.length > MAX_BYTES) throw new XmlError('El fichero supera los 20 MB.');
    if ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff)) {
      throw new XmlError('Codificación UTF-16 no admitida: usa UTF-8 o ISO-8859-1.');
    }
    const bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
    const start = String.fromCharCode(...bytes.subarray(bom ? 3 : 0, 200));
    const declaration = start.startsWith('<?xml') ? start.slice(0, start.indexOf('?>') + 1) : '';
    const found = /encoding[ \t\r\n]*=[ \t\r\n]*["']([A-Za-z0-9._-]*)["']/.exec(declaration);
    const encoding = found ? found[1].toUpperCase() : 'UTF-8';
    if (encoding === 'ISO-8859-1' && !bom) {
      // TextDecoder trata «iso-8859-1» como Windows-1252: aquí cada byte es su punto de código.
      const parts = [];
      for (let i = 0; i < bytes.length; i += 0x8000) parts.push(String.fromCharCode(...bytes.subarray(i, i + 0x8000)));
      return parts.join('');
    }
    if (encoding !== 'UTF-8') {
      throw new XmlError(bom ? 'El fichero empieza con la marca UTF-8 pero declara otra codificación.'
        : `Codificación «${clip(found[1])}» no admitida: usa UTF-8 o ISO-8859-1.`, 1);
    }
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      const lossy = new TextDecoder('utf-8').decode(bytes);
      throw new XmlError('Hay bytes que no son UTF-8 válido.', lineAt(lossy, lossy.indexOf('�')));
    }
  }

  const INVALID_CHAR = /[^\t\n\r\x20-퟿-�\u{10000}-\u{10FFFF}]/u;
  const NAME = /^[A-Za-z_\u0080-￿][A-Za-z0-9._\-\u0080-￿]*(:[A-Za-z_\u0080-￿][A-Za-z0-9._\-\u0080-￿]*)?$/;
  const NAMED = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

  // Devuelve el elemento raíz: { name, uri, attrs, children, text }.
  function parseXml(source) {
    if (source.length > MAX_BYTES) throw new XmlError('El fichero supera los 20 MB.');
    const text = source.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
    let pos = 0;
    const fail = (message, at = pos) => { throw new XmlError(message, lineAt(text, at)); };

    const invalid = INVALID_CHAR.exec(text);
    if (invalid) fail('Carácter no permitido en XML.', invalid.index);

    function decodeEntities(raw, at) {
      let amp = raw.indexOf('&');
      if (amp === -1) return raw;
      let out = '';
      let done = 0;
      while (amp !== -1) {
        const end = raw.indexOf(';', amp + 1);
        if (end === -1) fail('«&» sin escapar o entidad sin cerrar.', at + amp);
        const ref = raw.slice(amp + 1, end);
        let char = Object.hasOwn(NAMED, ref) ? NAMED[ref] : null;
        if (char === null && /^#(x[0-9A-Fa-f]+|[0-9]+)$/.test(ref)) {
          const code = ref[1] === 'x' ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
          if (code <= 0x10ffff && !INVALID_CHAR.test(String.fromCodePoint(code))) char = String.fromCodePoint(code);
        }
        if (char === null) fail(`Entidad no admitida: «&${clip(ref)};».`, at + amp);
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
      if (!NAME.test(name)) fail('Nombre de elemento o atributo no válido.');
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

    function readElement() {
      pos++;
      const raw = readName();
      const attributes = new Map();
      let selfClosing = false;
      for (;;) {
        const spaced = skipSpace();
        if (text[pos] === '>') { pos++; break; }
        if (text.startsWith('/>', pos)) { pos += 2; selfClosing = true; break; }
        if (pos >= text.length) fail(`Etiqueta <${clip(raw)}> sin cerrar.`);
        if (!spaced) fail(`Etiqueta <${clip(raw)}> mal formada.`);
        const name = readName();
        skipSpace();
        if (text[pos] !== '=') fail(`El atributo «${clip(name)}» no tiene valor.`);
        pos++;
        skipSpace();
        const quote = text[pos];
        if (quote !== '"' && quote !== "'") fail(`El valor del atributo «${clip(name)}» debe ir entre comillas.`);
        const from = pos + 1;
        const end = skipTo(quote, from, `Valor del atributo «${clip(name)}» sin cerrar.`);
        const value = text.slice(from, end);
        if (value.includes('<')) fail('«<» no permitido dentro de un atributo.', from);
        if (attributes.has(name)) fail(`Atributo «${clip(name)}» repetido.`, from);
        attributes.set(name, decodeEntities(value, from));
        if (attributes.size > MAX_ATTRIBUTES) fail('Demasiados atributos en un elemento.');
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
      for (const [name, value] of attributes) {
        if (declares(name)) continue;
        const colon = name.indexOf(':');
        if (colon === -1) attrs[name] = value;
        else if (!scope[name.slice(0, colon)]) fail(`Prefijo «${clip(name.slice(0, colon))}» sin declarar.`);
      }
      const colon = raw.indexOf(':');
      const prefix = colon === -1 ? '' : raw.slice(0, colon);
      if (prefix && !scope[prefix]) fail(`Prefijo «${clip(prefix)}» sin declarar.`);
      const node = { name: raw.slice(colon + 1), uri: scope[prefix] || '', attrs, children: [], text: '' };

      if (++elements > MAX_ELEMENTS) fail('El fichero tiene demasiados elementos.');
      if (parent) parent.node.children.push(node);
      else if (rootNode) fail('Hay más de un elemento raíz.');
      else rootNode = node;
      if (!selfClosing) {
        if (stack.length >= MAX_DEPTH) fail(`Anidamiento excesivo (más de ${MAX_DEPTH} niveles).`);
        stack.push({ raw, node, scope });
      }
    }

    if (/^<\?xml[ \t\n]/.test(text)) skipTo('?>', 5, 'Declaración XML sin cerrar.');

    while (pos < text.length) {
      const top = stack[stack.length - 1];
      if (text[pos] !== '<') {
        let end = text.indexOf('<', pos);
        if (end === -1) end = text.length;
        const raw = text.slice(pos, end);
        if (top) {
          const bad = raw.indexOf(']]>');
          if (bad !== -1) fail('«]]>» no permitido en el texto.', pos + bad);
          top.node.text += decodeEntities(raw, pos);
        } else if (/[^ \t\n]/.test(raw)) fail('Hay texto fuera del elemento raíz.');
        pos = end;
      } else if (text.startsWith('<!--', pos)) {
        const from = pos + 4;
        const end = skipTo('-->', from, 'Comentario sin cerrar.');
        const body = text.slice(from, end);
        if (body.includes('--') || body.endsWith('-')) fail('«--» no permitido dentro de un comentario.', from);
      } else if (text.startsWith('<![CDATA[', pos)) {
        if (!top) fail('CDATA fuera del elemento raíz.');
        const from = pos + 9;
        const end = skipTo(']]>', from, 'Sección CDATA sin cerrar.');
        top.node.text += text.slice(from, end);
      } else if (text.startsWith('<!', pos)) {
        fail('DOCTYPE y declaraciones DTD no admitidos (pueden definir entidades externas).');
      } else if (text.startsWith('<?', pos)) {
        if (/^<\?xml[ \t\n?]/i.test(text.slice(pos, pos + 6))) fail('La declaración XML solo puede ir al principio.');
        skipTo('?>', pos + 2, 'Instrucción de proceso sin cerrar.');
      } else if (text[pos + 1] === '/') {
        pos += 2;
        const name = readName();
        skipSpace();
        if (text[pos] !== '>') fail('Etiqueta de cierre mal formada.');
        pos++;
        if (!top) fail(`Cierre </${clip(name)}> sin apertura.`);
        if (top.raw !== name) fail(`Se cierra </${clip(name)}> pero está abierto <${clip(top.raw)}>.`);
        stack.pop();
      } else readElement();
    }
    if (stack.length) fail(`El fichero termina sin cerrar <${clip(stack[stack.length - 1].raw)}>.`);
    if (!rootNode) fail('El fichero no contiene ningún elemento XML.');
    return rootNode;
  }

  const api = { decodeXml, parseXml, XmlError, MAX_BYTES };
  root.Remesa = Object.assign(root.Remesa || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
