'use strict';
// Validación de parámetros de ruta (lista blanca). Lo que no cumple el patrón se trata como "no existe".

const PATRON_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function idValido(valor) {
  if (typeof valor !== 'string' || !/^[1-9]\d{0,9}$/.test(valor)) return null;
  const numero = Number(valor);
  return numero <= 4294967295 ? numero : null;
}

function uuidValido(valor) {
  return typeof valor === 'string' && PATRON_UUID.test(valor) ? valor : null;
}

module.exports = { idValido, uuidValido };
