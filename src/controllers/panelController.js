'use strict';
// Páginas de inicio de cada rol. Los módulos se completan en sus ramas feature/*.

function inicioAnalista(req, res) {
  res.render('analista/inicio', { titulo: 'Portal del analista' });
}

function inicioAuditor(req, res) {
  res.render('auditor/inicio', { titulo: 'Panel del Auditor Líder' });
}

module.exports = { inicioAnalista, inicioAuditor };
