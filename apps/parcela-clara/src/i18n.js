// Textos traducibles. t`…` marca cada frase: la plantilla española, con huecos «{n}», es la clave del catálogo.
// Traducciones propias, sin revisión de un hablante nativo. Script clásico: file:// y require() en Node.
(function (root) {
  'use strict';

  const LANGS = ['es', 'en', 'fr'];

  // Clave → [inglés, francés]. Un Map: ninguna clave hereda nada de Object.prototype.
  const CATALOG = new Map([
    // --- Mensaje y ubicación ---
    ['Hola:', ['Hello,', 'Bonjour,']],
    ['Hemos revisado el formato y la geometría del fichero de parcelas «{0}».', [
      'We have checked the format and geometry of the plot file “{0}”.', 'Nous avons vérifié le format et la géométrie du fichier de parcelles « {0} ».']],
    ['No hemos podido revisarlo: {0}', ['We could not check it: {0}', 'Nous n’avons pas pu le vérifier : {0}']],
    ['Parcelas leídas: {0}. Exportables: {1}. Excluidas: {2}.', [
      'Plots read: {0}. Exportable: {1}. Excluded: {2}.', 'Parcelles lues : {0}. Exportables : {1}. Exclues : {2}.']],
    ['Errores que hay que corregir', ['Errors that must be corrected', 'Erreurs à corriger']],
    ['Avisos que conviene revisar', ['Warnings worth reviewing', 'Avertissements à vérifier']],
    ['Cambios que hemos hecho en los datos', ['Changes we have made to the data', 'Modifications apportées aux données']],
    ['{0} ({1}):', ['{0} ({1}):', '{0} ({1}) :']],
    ['- {0}: {1}', ['- {0}: {1}', '- {0} : {1}']],
    ['- … y {0} más que no caben en este mensaje (pídanos el informe completo).', [
      '- … and {0} more that do not fit in this message (ask us for the full report).',
      '- … et {0} autres qui ne tiennent pas dans ce message (demandez-nous le rapport complet).']],
    ['Le agradeceremos que corrija los errores y nos envíe de nuevo el fichero.', [
      'Please correct the errors and send us the file again.', 'Merci de corriger les erreurs et de nous renvoyer le fichier.']],
    ['No hemos detectado errores en lo revisado, pero puede haber contenido sin revisar o sin exportar: vea los avisos del fichero.', [
      'We found no errors in what was checked, but some content may not have been checked or exported: see the warnings about the file.',
      'Nous n’avons détecté aucune erreur dans ce qui a été vérifié, mais certains contenus n’ont peut-être pas été vérifiés ou exportés : voir les avertissements sur le fichier.']],
    ['No hemos detectado errores en las comprobaciones de formato y geometría realizadas.', [
      'We found no errors in the format and geometry checks performed.', 'Nous n’avons détecté aucune erreur lors des contrôles de format et de géométrie effectués.']],
    ['Gracias.', ['Thank you.', 'Merci.']],
    ['Fichero', ['File', 'Fichier']],
    ['Parcela {0}{1}{2}', ['Plot {0}{1}{2}', 'Parcelle {0}{1}{2}']],
    [' («{0}»)', [' (“{0}”)', ' (« {0} »)']],
    [', fila {0}', [', row {0}', ', ligne {0}']],

    // --- Fragmentos ---
    ['«{0}»', ['“{0}”', '« {0} »']],
    ['{0} y {1} más', ['{0} and {1} more', '{0} et {1} autres']],
    ['{0} y {1}', ['{0} and {1}', '{0} et {1}']],
    [' y {0} pares más', [' and {0} more pairs', ' et {0} autres paires']],
    ['{0} ({1} veces)', ['{0} ({1} times)', '{0} ({1} fois)']],
    ['sin nombre', ['unnamed', 'sans nom']],
    ['columna {0} sin nombre', ['unnamed column {0}', 'colonne {0} sans nom']],
    ['longitud', ['longitude', 'longitude']],
    ['latitud', ['latitude', 'latitude']],
    ['se solapan o uno contiene al otro', ['overlap, or one contains the other', 'se chevauchent, ou l’un contient l’autre']],
    ['comparten un tramo de lado', ['share part of a side', 'partagent une portion de côté']],

    // --- XML ---
    ['Línea {0}: {1}', ['Line {0}: {1}', 'Ligne {0} : {1}']],
    ['Carácter no permitido en XML.', ['Character not allowed in XML.', 'Caractère non autorisé en XML.']],
    ['«&» sin escapar o entidad sin cerrar.', ['Unescaped “&” or unterminated entity.', '« & » non échappé ou entité non terminée.']],
    ['Entidad no admitida: «&{0};».', ['Unsupported entity: “&{0};”.', 'Entité non prise en charge : « &{0}; ».']],
    ['Nombre de elemento o atributo no válido.', ['Invalid element or attribute name.', 'Nom d’élément ou d’attribut non valide.']],
    ['Etiqueta <{0}> sin cerrar.', ['Unterminated tag <{0}>.', 'Balise <{0}> non terminée.']],
    ['Etiqueta <{0}> mal formada.', ['Malformed tag <{0}>.', 'Balise <{0}> mal formée.']],
    ['El atributo «{0}» no tiene valor.', ['The attribute “{0}” has no value.', 'L’attribut « {0} » n’a pas de valeur.']],
    ['El valor del atributo «{0}» debe ir entre comillas.', [
      'The value of the attribute “{0}” must be quoted.', 'La valeur de l’attribut « {0} » doit être entre guillemets.']],
    ['Valor del atributo «{0}» sin cerrar.', ['Unterminated value of the attribute “{0}”.', 'Valeur de l’attribut « {0} » non terminée.']],
    ['«<» no permitido dentro de un atributo.', ['“<” is not allowed inside an attribute.', '« < » n’est pas autorisé dans un attribut.']],
    ['Atributo «{0}» repetido.', ['Duplicate attribute “{0}”.', 'Attribut « {0} » en double.']],
    ['Demasiados atributos en un elemento.', ['Too many attributes in one element.', 'Trop d’attributs dans un élément.']],
    ['Prefijo «{0}» sin declarar.', ['Undeclared prefix “{0}”.', 'Préfixe « {0} » non déclaré.']],
    ['Atributo «{0}» repetido con otro prefijo.', ['Attribute “{0}” repeated with another prefix.', 'Attribut « {0} » répété avec un autre préfixe.']],
    ['El fichero tiene demasiados elementos o atributos.', ['The file has too many elements or attributes.', 'Le fichier contient trop d’éléments ou d’attributs.']],
    ['Hay más de un elemento raíz.', ['There is more than one root element.', 'Il y a plus d’un élément racine.']],
    ['Anidamiento excesivo (más de {0} niveles).', ['Excessive nesting (more than {0} levels).', 'Imbrication excessive (plus de {0} niveaux).']],
    ['Declaración XML mal formada.', ['Malformed XML declaration.', 'Déclaration XML mal formée.']],
    ['«]]>» no permitido en el texto.', ['“]]>” is not allowed in text.', '« ]]> » n’est pas autorisé dans le texte.']],
    ['Hay texto fuera del elemento raíz.', ['There is text outside the root element.', 'Il y a du texte en dehors de l’élément racine.']],
    ['Comentario sin cerrar.', ['Unterminated comment.', 'Commentaire non terminé.']],
    ['«--» no permitido dentro de un comentario.', ['“--” is not allowed inside a comment.', '« -- » n’est pas autorisé dans un commentaire.']],
    ['CDATA fuera del elemento raíz.', ['CDATA outside the root element.', 'CDATA en dehors de l’élément racine.']],
    ['Sección CDATA sin cerrar.', ['Unterminated CDATA section.', 'Section CDATA non terminée.']],
    ['DOCTYPE y declaraciones DTD no admitidos (pueden definir entidades externas).', [
      'DOCTYPE and DTD declarations are not accepted (they can define external entities).',
      'DOCTYPE et les déclarations DTD ne sont pas acceptés (ils peuvent définir des entités externes).']],
    ['La declaración XML solo puede ir al principio.', ['The XML declaration is only allowed at the start.', 'La déclaration XML n’est autorisée qu’au début.']],
    ['Instrucción de proceso mal formada.', ['Malformed processing instruction.', 'Instruction de traitement mal formée.']],
    ['Instrucción de proceso sin cerrar.', ['Unterminated processing instruction.', 'Instruction de traitement non terminée.']],
    ['Etiqueta de cierre mal formada.', ['Malformed closing tag.', 'Balise fermante mal formée.']],
    ['Cierre </{0}> sin apertura.', ['Closing tag </{0}> without an opening tag.', 'Balise fermante </{0}> sans balise ouvrante.']],
    ['Se cierra </{0}> pero está abierto <{1}>.', ['</{0}> is closed but <{1}> is open.', '</{0}> est fermée alors que <{1}> est ouverte.']],
    ['El fichero termina sin cerrar <{0}>.', ['The file ends without closing <{0}>.', 'Le fichier se termine sans fermer <{0}>.']],
    ['El fichero no contiene ningún elemento XML.', ['The file contains no XML element.', 'Le fichier ne contient aucun élément XML.']],

    // --- JSON y GeoJSON ---
    ['JSON no válido (línea {0}): {1}.', ['Invalid JSON (line {0}): {1}.', 'JSON non valide (ligne {0}) : {1}.']],
    ['cadena sin cerrar', ['unterminated string', 'chaîne non terminée']],
    ['carácter de control dentro de una cadena', ['control character inside a string', 'caractère de contrôle dans une chaîne']],
    ['secuencia de escape no válida', ['invalid escape sequence', 'séquence d’échappement non valide']],
    ['se esperaba el nombre de un miembro entre comillas', ['a quoted member name was expected', 'un nom de membre entre guillemets était attendu']],
    ['clave repetida «{0}»', ['duplicate key “{0}”', 'clé en double « {0} »']],
    ['falta «:»', ['missing “:”', '« : » manquant']],
    ['el fichero tiene demasiados valores', ['the file has too many values', 'le fichier contient trop de valeurs']],
    ['anidamiento excesivo (más de {0} niveles)', ['excessive nesting (more than {0} levels)', 'imbrication excessive (plus de {0} niveaux)']],
    ['el fichero está incompleto', ['the file is incomplete', 'le fichier est incomplet']],
    ['valor no reconocido', ['unrecognised value', 'valeur non reconnue']],
    ['hay contenido después del final', ['there is content after the end', 'il y a du contenu après la fin']],
    ['falta «,» o el cierre', ['missing “,” or closing bracket', '« , » ou fermeture manquante']],
    ['El miembro «crs» no es WGS 84. No se reproyecta: exporta las coordenadas en WGS 84 (longitud, latitud).', [
      'The “crs” member is not WGS 84. Nothing is reprojected: export the coordinates in WGS 84 (longitude, latitude).',
      'Le membre « crs » n’est pas en WGS 84. Aucune reprojection n’est faite : exportez les coordonnées en WGS 84 (longitude, latitude).']],
    ['Miembros del GeoJSON que no se exportan: {0}.', ['GeoJSON members that are not exported: {0}.', 'Membres GeoJSON non exportés : {0}.']],
    ['La geometría no es un objeto GeoJSON con «type».', [
      'The geometry is not a GeoJSON object with “type”.', 'La géométrie n’est pas un objet GeoJSON avec « type ».']],
    ['La geometría tiene un miembro «{0}» que no le corresponde.', [
      'The geometry has a member “{0}” that does not belong there.', 'La géométrie contient un membre « {0} » qui n’y a pas sa place.']],
    ['El elemento no es un objeto «Feature».', ['The item is not a “Feature” object.', 'L’élément n’est pas un objet « Feature ».']],
    ['El «Feature» tiene un miembro «{0}» que no le corresponde.', [
      'The “Feature” has a member “{0}” that does not belong there.', 'Le « Feature » contient un membre « {0} » qui n’y a pas sa place.']],
    ['«properties» no es un objeto.', ['“properties” is not an object.', '« properties » n’est pas un objet.']],
    ['La «FeatureCollection» no tiene una lista «features».', [
      'The “FeatureCollection” has no “features” list.', 'La « FeatureCollection » n’a pas de liste « features ».']],
    ['La «FeatureCollection» tiene un miembro «{0}» que no le corresponde.', [
      'The “FeatureCollection” has a member “{0}” that does not belong there.', 'La « FeatureCollection » contient un membre « {0} » qui n’y a pas sa place.']],
    ['El JSON no es un GeoJSON: se esperaba «FeatureCollection», «Feature» o una geometría.', [
      'The JSON is not GeoJSON: “FeatureCollection”, “Feature” or a geometry was expected.',
      'Le JSON n’est pas un GeoJSON : « FeatureCollection », « Feature » ou une géométrie était attendu.']],
    ['Geometría suelta envuelta en un «Feature».', ['Bare geometry wrapped in a “Feature”.', 'Géométrie isolée placée dans un « Feature ».']],

    // --- KML ---
    ['<{0}> debe tener exactamente un <{1}>.', ['<{0}> must have exactly one <{1}>.', '<{0}> doit contenir exactement un <{1}>.']],
    ['<coordinates> contiene otros elementos.', ['<coordinates> contains other elements.', '<coordinates> contient d’autres éléments.']],
    ['Hay un elemento <coordinates> vacío.', ['There is an empty <coordinates> element.', 'Il y a un élément <coordinates> vide.']],
    ['Coordenada mal formada «{0}»: se espera «longitud,latitud» sin espacios.', [
      'Malformed coordinate “{0}”: “longitude,latitude” without spaces is expected.',
      'Coordonnée mal formée « {0} » : « longitude,latitude » sans espaces est attendu.']],
    ['Un <Point> debe tener una sola posición.', ['A <Point> must have a single position.', 'Un <Point> doit avoir une seule position.']],
    ['El polígono tiene huecos (<innerBoundaryIs>): divide la parcela en polígonos sin huecos.', [
      'The polygon has holes (<innerBoundaryIs>): split the plot into polygons without holes.',
      'Le polygone comporte des trous (<innerBoundaryIs>) : divisez la parcelle en polygones sans trous.']],
    ['Elemento <{0}> no admitido dentro de <Polygon>.', ['Element <{0}> is not accepted inside <Polygon>.', 'Élément <{0}> non accepté dans <Polygon>.']],
    ['<outerBoundaryIs> solo puede contener un <LinearRing>.', [
      '<outerBoundaryIs> may only contain one <LinearRing>.', '<outerBoundaryIs> ne peut contenir qu’un seul <LinearRing>.']],
    ['<MultiGeometry> solo admite varios puntos o varios polígonos, sin mezclarlos ni incluir otros elementos.', [
      '<MultiGeometry> only accepts several points or several polygons, without mixing them or including other elements.',
      '<MultiGeometry> n’accepte que plusieurs points ou plusieurs polygones, sans les mélanger ni inclure d’autres éléments.']],
    ['Geometría <{0}> no admitida: usa puntos o polígonos.', [
      'Geometry <{0}> is not accepted: use points or polygons.', 'Géométrie <{0}> non acceptée : utilisez des points ou des polygones.']],
    ['Hay datos de <ExtendedData> mal formados: cada valor debe ser un único texto en <value> o <SimpleData>.', [
      'Some <ExtendedData> data is malformed: each value must be a single text in <value> or <SimpleData>.',
      'Certaines données <ExtendedData> sont mal formées : chaque valeur doit être un texte unique dans <value> ou <SimpleData>.']],
    ['Datos de <ExtendedData> no reconocidos, no se exportan: {0}.', [
      'Unrecognised <ExtendedData> data, not exported: {0}.', 'Données <ExtendedData> non reconnues, non exportées : {0}.']],
    ['Datos repetidos en <ExtendedData>: {0}.', ['Duplicate data in <ExtendedData>: {0}.', 'Données en double dans <ExtendedData> : {0}.']],
    ['El <Placemark> tiene más de un <name> o un <name> que no es solo texto.', [
      'The <Placemark> has more than one <name>, or a <name> that is not plain text.',
      'Le <Placemark> a plusieurs <name>, ou un <name> qui n’est pas un simple texte.']],
    ['El <name> no se exporta: «ProductionPlace» ya viene en <ExtendedData>.', [
      'The <name> is not exported: “ProductionPlace” is already given in <ExtendedData>.',
      'Le <name> n’est pas exporté : « ProductionPlace » figure déjà dans <ExtendedData>.']],
    ['La <description> no se exporta.', ['The <description> is not exported.', 'La <description> n’est pas exportée.']],
    ['El <Placemark> tiene varias geometrías.', ['The <Placemark> has several geometries.', 'Le <Placemark> contient plusieurs géométries.']],
    ['El fichero XML no es un KML (falta el elemento raíz <kml>).', [
      'The XML file is not KML (the <kml> root element is missing).', 'Le fichier XML n’est pas un KML (l’élément racine <kml> est absent).']],
    ['El elemento <{0}> no se reconoce (debe escribirse <Placemark>): no se exporta.', [
      'The element <{0}> is not recognised (it must be written <Placemark>): it is not exported.',
      'L’élément <{0}> n’est pas reconnu (il doit s’écrire <Placemark>) : il n’est pas exporté.']],
    ['Hay un <NetworkLink>: su contenido externo no se carga ni se revisa. Pide ese fichero aparte.', [
      'There is a <NetworkLink>: its external content is neither loaded nor checked. That file must be sent separately.',
      'Il y a un <NetworkLink> : son contenu externe n’est ni chargé ni vérifié. Ce fichier doit être transmis séparément.']],
    ['El elemento <{0}> no se exporta.', ['The element <{0}> is not exported.', 'L’élément <{0}> n’est pas exporté.']],
    ['Hay un <ExtendedData> fuera de un <Placemark>: sus datos no se aplican a ninguna parcela.', [
      'There is an <ExtendedData> outside any <Placemark>: its data is not applied to any plot.',
      'Il y a un <ExtendedData> en dehors d’un <Placemark> : ses données ne s’appliquent à aucune parcelle.']],
    ['Hay un <{0}> que no cuelga directamente de un <Placemark>: no se exporta.', [
      'There is a <{0}> that is not a direct child of a <Placemark>: it is not exported.',
      'Il y a un <{0}> qui n’est pas un enfant direct d’un <Placemark> : il n’est pas exporté.']],
    ['{0} <Placemark> sin geometría reconocida (no son parcelas y no se exportan): {1}.', [
      '{0} <Placemark> without a recognised geometry (not plots, not exported): {1}.',
      '{0} <Placemark> sans géométrie reconnue (ce ne sont pas des parcelles, non exportés) : {1}.']],
    ['Codificación «{0}» no admitida: guarda el KML en UTF-8.', [
      'Encoding “{0}” is not accepted: save the KML as UTF-8.', 'Encodage « {0} » non accepté : enregistrez le KML en UTF-8.']],

    // --- CSV y detección del tipo ---
    ['Hay unas comillas mal puestas entre las líneas {0} y {1}.', [
      'There are misplaced quotation marks between lines {0} and {1}.', 'Des guillemets sont mal placés entre les lignes {0} et {1}.']],
    ['El CSV supera el millón de filas.', ['The CSV exceeds one million rows.', 'Le CSV dépasse un million de lignes.']],
    ['La línea {0} del CSV supera las {1} columnas.', ['CSV line {0} exceeds {1} columns.', 'La ligne {0} du CSV dépasse {1} colonnes.']],
    ['Hay unas comillas sin cerrar a partir de la línea {0}.', [
      'There are unclosed quotation marks from line {0} onwards.', 'Des guillemets ne sont pas fermés à partir de la ligne {0}.']],
    ['El fichero está vacío.', ['The file is empty.', 'Le fichier est vide.']],
    ['La columna «{0}» está repetida en la cabecera.', ['The column “{0}” is repeated in the header.', 'La colonne « {0} » est répétée dans l’en-tête.']],
    ['No se reconoce el fichero: no es GeoJSON ni KML, y como CSV le faltan las columnas obligatorias {0} (la primera fila debe ser la cabecera).', [
      'The file is not recognised: it is neither GeoJSON nor KML and, read as CSV, it lacks the required columns {0} (the first row must be the header).',
      'Fichier non reconnu : ce n’est ni un GeoJSON ni un KML et, lu comme CSV, il lui manque les colonnes obligatoires {0} (la première ligne doit être l’en-tête).']],
    ['El CSV supera las {0} parcelas: divídelo en varios ficheros.', [
      'The CSV exceeds {0} plots: split it into several files.', 'Le CSV dépasse {0} parcelles : divisez-le en plusieurs fichiers.']],
    ['Falta el «id».', ['The “id” is missing.', 'L’« id » est manquant.']],
    ['El mismo «id» aparece en filas no consecutivas: agrupa sus vértices o usa un «id» distinto.', [
      'The same “id” appears in non-consecutive rows: group its vertices or use a different “id”.',
      'Le même « id » figure sur des lignes non consécutives : regroupez ses sommets ou utilisez un autre « id ».']],
    ['La fila tiene {0} campos y la cabecera {1} (¿comas decimales sin comillas?).', [
      'The row has {0} fields and the header {1} (unquoted decimal commas?).',
      'La ligne a {0} champs et l’en-tête {1} (virgules décimales sans guillemets ?).']],
    ['{0} cambia entre filas con el mismo «id».', ['{0} changes between rows with the same “id”.', '{0} : valeur différente entre des lignes de même « id ».']],
    ['Filas con «lat» y «lon» sin parte decimal: {0}. En un CSV separado por «,», puede ser una coma decimal sin comillas que ha desplazado columnas.', [
      'Rows with “lat” and “lon” without a decimal part: {0}. In a comma-separated CSV, an unquoted decimal comma may have shifted the columns.',
      'Lignes dont « lat » et « lon » n’ont pas de partie décimale : {0}. Dans un CSV séparé par des virgules, une virgule décimale sans guillemets a pu décaler les colonnes.']],
    ['Columnas no reconocidas, no se exportan: {0}.', ['Unrecognised columns, not exported: {0}.', 'Colonnes non reconnues, non exportées : {0}.']],
    ['El texto no es {0} válido.', ['The text is not valid {0}.', 'Le texte n’est pas du {0} valide.']],
    ['Es un KMZ u otro fichero comprimido (ZIP), que no se admite: descomprímelo y carga el .kml que contiene.', [
      'This is a KMZ or another compressed (ZIP) file, which is not accepted: unzip it and provide the .kml inside.',
      'Il s’agit d’un KMZ ou d’un autre fichier compressé (ZIP), non accepté : décompressez-le et fournissez le .kml qu’il contient.']],
    ['El GeoJSON debe estar en UTF-8.', ['GeoJSON must be encoded in UTF-8.', 'Le GeoJSON doit être encodé en UTF-8.']],
    ['El fichero es binario: solo se admiten GeoJSON, KML y CSV.', [
      'This is a binary file: only GeoJSON, KML and CSV are accepted.', 'Il s’agit d’un fichier binaire : seuls GeoJSON, KML et CSV sont acceptés.']],
    ['El CSV mezcla codificaciones (parte en UTF-8 y parte no): guárdalo entero en UTF-8.', [
      'The CSV mixes encodings (partly UTF-8, partly not): save the whole file as UTF-8.',
      'Le CSV mélange des encodages (une partie en UTF-8, une autre non) : enregistrez-le entièrement en UTF-8.']],
    ['El CSV no es UTF-8: se ha leído como Windows-1252. Comprueba acentos y eñes.', [
      'The CSV is not UTF-8: it was read as Windows-1252. Check accented letters.',
      'Le CSV n’est pas en UTF-8 : il a été lu comme Windows-1252. Vérifiez les lettres accentuées.']],

    // --- Coordenadas y geometría ---
    ['La {0} no es un número.', ['The {0} is not a number.', 'La {0} n’est pas un nombre.']],
    ['Falta la {0}.', ['The {0} is missing.', 'La {0} est manquante.']],
    ['La {0} «{1}» usa notación exponencial: escribe todos los decimales.', [
      'The {0} “{1}” uses exponential notation: write out all the decimals.', 'La {0} « {1} » est en notation exponentielle : écrivez toutes les décimales.']],
    ['La {0} «{1}» no es un número finito.', ['The {0} “{1}” is not a finite number.', 'La {0} « {1} » n’est pas un nombre fini.']],
    ['La {0} «{1}» está fuera de ±{2}. Orden: longitud, latitud en WGS 84.', [
      'The {0} “{1}” is outside ±{2}. Order: longitude, latitude in WGS 84.', 'La {0} « {1} » est hors de ±{2}. Ordre : longitude, latitude en WGS 84.']],
    ['Cada posición debe ser [longitud, latitud], con la altitud como mucho.', [
      'Each position must be [longitude, latitude], optionally followed by altitude.', 'Chaque position doit être [longitude, latitude], éventuellement suivie de l’altitude.']],
    ['La altitud no es un número.', ['The altitude is not a number.', 'L’altitude n’est pas un nombre.']],
    ['Un lado abarca más de 180° de longitud (antimeridiano): divide la parcela.', [
      'A side spans more than 180° of longitude (antimeridian): split the plot.',
      'Un côté couvre plus de 180° de longitude (antiméridien) : divisez la parcelle.']],
    ['El anillo repite un vértice en puntos no consecutivos (se toca a sí mismo).', [
      'The ring repeats a vertex at non-consecutive points (it touches itself).', 'L’anneau répète un sommet en des points non consécutifs (il se touche lui-même).']],
    ['El polígono tiene área nula (todos los vértices están en línea).', [
      'The polygon has zero area (all vertices are in a line).', 'Le polygone a une surface nulle (tous les sommets sont alignés).']],
    ['El contorno forma un pico que vuelve sobre sí mismo en el vértice {0}.', [
      'The outline forms a spike that doubles back on itself at vertex {0}.', 'Le contour forme une pointe qui revient sur elle-même au sommet {0}.']],
    ['No se ha podido comprobar que los lados no se cruzan dentro del límite de cálculo: divide la parcela o el fichero.', [
      'It could not be checked within the computation limit that the sides do not cross: split the plot or the file.',
      'Impossible de vérifier dans la limite de calcul que les côtés ne se croisent pas : divisez la parcelle ou le fichier.']],
    ['Los lados que empiezan en los vértices {0} y {1} se cruzan, se tocan o se solapan.', [
      'The sides starting at vertices {0} and {1} cross, touch or overlap.', 'Les côtés commençant aux sommets {0} et {1} se croisent, se touchent ou se chevauchent.']],
    ['Hay un anillo vacío o que no es una lista de posiciones.', [
      'There is a ring that is empty or is not a list of positions.', 'Un anneau est vide ou n’est pas une liste de positions.']],
    ['El anillo está abierto (la última posición no es igual a la primera). Con «correcciones seguras» se cierra.', [
      'The ring is open (the last position differs from the first). The “safe corrections” option closes it.',
      'L’anneau est ouvert (la dernière position diffère de la première). L’option « corrections sûres » le ferme.']],
    ['El anillo necesita al menos 4 posiciones (3 vértices distintos y el de cierre).', [
      'The ring needs at least 4 positions (3 distinct vertices and the closing one).',
      'L’anneau doit compter au moins 4 positions (3 sommets distincts et celui de fermeture).']],
    ['Las coordenadas de «{0}» no tienen la estructura esperada.', [
      'The coordinates of “{0}” do not have the expected structure.', 'Les coordonnées de « {0} » n’ont pas la structure attendue.']],
    ['El polígono tiene huecos (más de un anillo): divide la parcela en polígonos sin huecos. No se borra ningún hueco.', [
      'The polygon has holes (more than one ring): split the plot into polygons without holes. No hole is deleted.',
      'Le polygone comporte des trous (plus d’un anneau) : divisez la parcelle en polygones sans trous. Aucun trou n’est supprimé.']],
    ['Un «MultiPoint» necesita 2 posiciones o más.', ['A “MultiPoint” needs 2 or more positions.', 'Un « MultiPoint » doit compter au moins 2 positions.']],
    ['«MultiPoint» con posiciones iguales tras truncar a 6 decimales: {0}{1}.', [
      '“MultiPoint” with identical positions after truncating to 6 decimals: {0}{1}.',
      '« MultiPoint » avec des positions identiques après troncature à 6 décimales : {0}{1}.']],
    ['El «MultiPolygon» está vacío.', ['The “MultiPolygon” is empty.', 'Le « MultiPolygon » est vide.']],
    ['«MultiPolygon» con un solo polígono: bastaría un «Polygon».', [
      '“MultiPolygon” with a single polygon: a “Polygon” would be enough.', '« MultiPolygon » avec un seul polygone : un « Polygon » suffirait.']],
    ['Polígono {0}: {1}', ['Polygon {0}: {1}', 'Polygone {0} : {1}']],
    ['No se ha podido comprobar dentro del límite de cálculo que los polígonos del «MultiPolygon» no se solapan: divide la parcela o el fichero.', [
      'It could not be checked within the computation limit that the polygons of the “MultiPolygon” do not overlap: split the plot or the file.',
      'Impossible de vérifier dans la limite de calcul que les polygones du « MultiPolygon » ne se chevauchent pas : divisez la parcelle ou le fichier.']],
    ['Los polígonos {0} del «MultiPolygon» {1}: sepáralos o únelos en uno.', [
      'Polygons {0} of the “MultiPolygon” {1}: separate them or merge them into one.',
      'Les polygones {0} du « MultiPolygon » {1} : séparez-les ou fusionnez-les.']],
    ['Polígonos del «MultiPolygon» que se tocan en algún punto: {0} pares (el primero, {1}).', [
      'Polygons of the “MultiPolygon” that touch at some point: {0} pairs (the first, {1}).',
      'Polygones du « MultiPolygon » qui se touchent en un point : {0} paires (la première, {1}).']],
    ['Geometría «{0}» no admitida: usa «Point», «MultiPoint», «Polygon» o «MultiPolygon».', [
      'Geometry “{0}” is not accepted: use “Point”, “MultiPoint”, “Polygon” or “MultiPolygon”.',
      'Géométrie « {0} » non acceptée : utilisez « Point », « MultiPoint », « Polygon » ou « MultiPolygon ».']],

    // --- Propiedades ---
    ['Propiedades con valor null tratadas como ausentes: {0}.', [
      'Properties with a null value treated as absent: {0}.', 'Propriétés de valeur null traitées comme absentes : {0}.']],
    ['Propiedad renombrada a «{0}»: antes {1}.', ['Property renamed to “{0}”: previously {1}.', 'Propriété renommée en « {0} » : auparavant {1}.']],
    ['La propiedad {0} debe escribirse «{1}». Con «correcciones seguras» se renombra.', [
      'The property {0} must be written “{1}”. The “safe corrections” option renames it.',
      'La propriété {0} doit s’écrire « {1} ». L’option « corrections sûres » la renomme.']],
    ['Hay varias propiedades que corresponden a «{0}»: deja solo una.', [
      'Several properties correspond to “{0}”: keep only one.', 'Plusieurs propriétés correspondent à « {0} » : n’en gardez qu’une.']],
    ['Propiedades que el sistema ignora y no se exportan: {0}.', [
      'Properties that the system ignores and that are not exported: {0}.', 'Propriétés ignorées par le système et non exportées : {0}.']],
    ['«{0}» debe ser un texto.', ['“{0}” must be a text.', '« {0} » doit être un texte.']],
    ['«ProducerCountry» «{0}» no es un código ISO 3166-1 alfa-2 en mayúsculas (por ejemplo, «CO»).', [
      '“ProducerCountry” “{0}” is not an upper-case ISO 3166-1 alpha-2 code (for example, “CO”).',
      '« ProducerCountry » « {0} » n’est pas un code ISO 3166-1 alpha-2 en majuscules (par exemple « CO »).']],
    ['Falta el país del productor («ProducerCountry»).', [
      'The producer country (“ProducerCountry”) is missing.', 'Le pays du producteur (« ProducerCountry ») est manquant.']],
    ['Opción «ganado» activa: comprueba si para ganado corresponde un polígono o puntos.', [
      '“Cattle” option on: check whether cattle require a polygon or points.',
      'Option « bétail » activée : vérifiez si le bétail requiert un polygone ou des points.']],
    ['Punto sin «Area»: el sistema asumirá 4 ha.', ['Point without “Area”: the system will assume 4 ha.', 'Point sans « Area » : le système supposera 4 ha.']],
    ['«Area» convertida de texto a número.', ['“Area” converted from text to number.', '« Area » convertie de texte en nombre.']],
    ['«Area» debe ser un número (hectáreas, con punto decimal), no un texto ni otro valor.', [
      '“Area” must be a number (hectares, with a decimal point), not a text or another value.',
      '« Area » doit être un nombre (hectares, avec un point décimal), et non un texte ou une autre valeur.']],
    ['«Area» «{0}» no es un número decimal admitido (sin notación exponencial, 40 caracteres como mucho).', [
      '“Area” “{0}” is not an accepted decimal number (no exponential notation, 40 characters at most).',
      '« Area » « {0} » n’est pas un nombre décimal accepté (sans notation exponentielle, 40 caractères au plus).']],
    ['«Area» de un punto debe ser de al menos 0,0001 ha.', [
      '“Area” of a point must be at least 0.0001 ha.', '« Area » d’un point doit être d’au moins 0,0001 ha.']],
    ['Un punto con «Area» mayor que 4 ha requiere polígono (salvo ganado).', [
      'A point with “Area” above 4 ha requires a polygon (except for cattle).',
      'Un point dont « Area » dépasse 4 ha requiert un polygone (sauf pour le bétail).']],
    ['«Area» debe ser un número positivo.', ['“Area” must be a positive number.', '« Area » doit être un nombre positif.']],

    // --- Revisión ---
    ['Falta la geometría.', ['The geometry is missing.', 'La géométrie est manquante.']],
    ['Coordenadas truncadas a 6 decimales, sin redondear: {0} (p. ej. {1}).', [
      'Coordinates truncated to 6 decimals, without rounding: {0} (e.g. {1}).', 'Coordonnées tronquées à 6 décimales, sans arrondi : {0} (p. ex. {1}).']],
    ['Altitud descartada en {0} posiciones.', ['Altitude discarded in {0} positions.', 'Altitude supprimée dans {0} positions.']],
    ['Vértices consecutivos repetidos eliminados: {0}.', ['Repeated consecutive vertices removed: {0}.', 'Sommets consécutifs répétés supprimés : {0}.']],
    ['Anillos cerrados repitiendo el primer vértice: {0}.', [
      'Rings closed by repeating the first vertex: {0}.', 'Anneaux fermés en répétant le premier sommet : {0}.']],
    ['Coordenadas con menos de 6 decimales: {0}. La definición legal pide al menos 6; el sistema rellena con ceros.', [
      'Coordinates with fewer than 6 decimals: {0}. The legal definition requires at least 6; the system pads with zeros.',
      'Coordonnées avec moins de 6 décimales : {0}. La définition légale en exige au moins 6 ; le système complète avec des zéros.']],
    ['La parcela sola no cabe en una parte de 25 000 000 bytes.', [
      'The plot on its own does not fit in a part of 25,000,000 bytes.', 'La parcelle à elle seule ne tient pas dans une partie de 25 000 000 octets.']],
    ['Solo se revisan {0} ficheros a la vez.', ['Only {0} files are checked at a time.', 'Seuls {0} fichiers sont vérifiés à la fois.']],
    ['El fichero supera los 30 000 000 bytes.', ['The file exceeds 30,000,000 bytes.', 'Le fichier dépasse 30 000 000 octets.']],
    ['Con este fichero el lote supera los 100 000 000 bytes: revísalo en otra tanda.', [
      'With this file the batch exceeds 100,000,000 bytes: check it in another batch.',
      'Avec ce fichier, le lot dépasse 100 000 000 octets : vérifiez-le dans un autre lot.']],
    ['No se ha podido leer el fichero{0}.', ['The file could not be read{0}.', 'Impossible de lire le fichier{0}.']],
    ['El lote supera las {0} parcelas o los {1} vértices: revisa este fichero en otra tanda.', [
      'The batch exceeds {0} plots or {1} vertices: check this file in another batch.',
      'Le lot dépasse {0} parcelles ou {1} sommets : vérifiez ce fichier dans un autre lot.']],
    ['El fichero no contiene ninguna parcela.', ['The file contains no plots.', 'Le fichier ne contient aucune parcelle.']],
    ['Geometría idéntica a la de la parcela {0} de «{1}».', [
      'Geometry identical to that of plot {0} in “{1}”.', 'Géométrie identique à celle de la parcelle {0} de « {1} ».']],
    ['Fallo inesperado al revisar el fichero ({0}).', [
      'Unexpected failure while checking the file ({0}).', 'Échec inattendu lors de la vérification du fichier ({0}).']],
  ]);

  const show = (value, lang) => {
    if (Array.isArray(value)) return value.map((item) => show(item, lang)).join(', ');
    return value instanceof Text ? value.in(lang) : String(value);
  };

  // Los huecos son otros textos (se traducen), listas o valores del fichero (se copian tal cual, una sola vez).
  class Text {
    constructor(key, values) {
      this.key = key;
      this.values = values;
    }

    in(lang) {
      const template = lang === 'es' ? this.key : CATALOG.get(this.key)?.[LANGS.indexOf(lang) - 1];
      if (!template) throw new Error(`Sin traducción a «${lang}»: ${this.key}`);
      return template.replace(/\{(\d+)\}/g, (_, i) => show(this.values[i], lang));
    }

    toString() {
      return this.in('es');
    }
  }

  // La clave se calcula una vez por plantilla: así la comparten todas las notas y no se repite en memoria.
  const KEYS = new WeakMap();
  const t = (strings, ...values) => {
    let key = KEYS.get(strings);
    if (key === undefined) KEYS.set(strings, key = strings.reduce((acc, part, i) => `${acc}{${i - 1}}${part}`));
    return new Text(key, values);
  };

  function translate(text, lang = 'es') {
    if (!LANGS.includes(lang)) throw new Error(`Idioma no admitido: «${lang}».`);
    if (!(text instanceof Text)) throw new TypeError(`Texto sin marcar con t: «${text}».`);
    return text.in(lang);
  }

  const api = { LANGS, CATALOG, t, translate };
  root.Parcela = Object.assign(root.Parcela || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
