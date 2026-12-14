#!/usr/bin/env node
'use strict';
// Crea un usuario (Analista o Auditor Líder) con su contraseña en hash bcrypt.
// Uso dentro de Docker:
//   docker compose exec app node scripts/crear-usuario.js --nombre "Ana López" --correo ana@uv.mx --rol analista
// La contraseña se pide sin mostrarse en pantalla (o se toma de la variable NUEVA_CONTRASENA).
const readline = require('node:readline');
const bcrypt = require('bcrypt');
const config = require('../src/config/env');
const pool = require('../src/config/db');
const Usuario = require('../src/models/usuarioModel');

const ROLES = ['analista', 'auditor'];
const MIN_LARGO = 12;
const MAX_BYTES = 72;

function argumentos() {
  const args = process.argv.slice(2);
  const valor = (nombre) => {
    const i = args.indexOf(`--${nombre}`);
    return i >= 0 ? args[i + 1] : undefined;
  };
  return { nombre: valor('nombre'), correo: valor('correo'), rol: valor('rol') };
}

function preguntarOculto(texto) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    let ocultar = false;
    rl._writeToOutput = (s) => { if (!ocultar) rl.output.write(s); };
    rl.question(texto, (respuesta) => {
      rl.output.write('\n');
      rl.close();
      resolve(respuesta);
    });
    ocultar = true;
  });
}

async function principal() {
  const { nombre, correo: correoCrudo, rol } = argumentos();
  const correo = String(correoCrudo || '').trim().toLowerCase();

  if (!nombre || nombre.length > 100) throw new Error('Indica --nombre (máximo 100 caracteres)');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo) || correo.length > 255) throw new Error('Indica un --correo válido');
  if (!ROLES.includes(rol)) throw new Error(`--rol debe ser uno de: ${ROLES.join(', ')}`);

  let contrasena = process.env.NUEVA_CONTRASENA;
  if (!contrasena) {
    contrasena = await preguntarOculto('Contraseña: ');
    const confirmacion = await preguntarOculto('Repite la contraseña: ');
    if (contrasena !== confirmacion) throw new Error('Las contraseñas no coinciden');
  }
  if (contrasena.length < MIN_LARGO) throw new Error(`La contraseña debe tener al menos ${MIN_LARGO} caracteres`);
  if (Buffer.byteLength(contrasena, 'utf8') > MAX_BYTES) throw new Error(`La contraseña no puede pasar de ${MAX_BYTES} bytes`);

  const hashContrasena = await bcrypt.hash(contrasena, config.login.bcryptCost);
  const id = await Usuario.crear({ nombre, correo, hashContrasena, rol });
  console.log(`Usuario creado: id ${id}, ${correo}, rol ${rol}`);
}

principal()
  .catch((error) => {
    const mensaje = error.code === 'ER_DUP_ENTRY' ? 'Ya existe un usuario con ese correo' : error.message;
    console.error(`Error: ${mensaje}`);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
