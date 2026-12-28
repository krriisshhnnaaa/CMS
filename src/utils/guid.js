import crypto from 'node:crypto';

const GUID_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const GUID_LENGTH = 16;
const GUID_REGEX = /^[A-Za-z0-9]{16}$/;

/**
 * Generates a cryptographically random 16-character alphanumeric GUID.
 * @returns {string}
 */
export function generateAccountGuid() {
  let result = '';
  for (let i = 0; i < GUID_LENGTH; i += 1) {
    result += GUID_ALPHABET[crypto.randomInt(0, GUID_ALPHABET.length)];
  }
  return result;
}

/**
 * Checks whether a string conforms to the 16-character GUID format.
 * @param {unknown} value
 * @returns {boolean}
 */
export function isValidAccountGuid(value) {
  return typeof value === 'string' && GUID_REGEX.test(value);
}
