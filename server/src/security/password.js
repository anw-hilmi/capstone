import argon2 from 'argon2'

async function hashPassword(password) {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
    hashLength: 32,
    saltLength: 16,
  })
}

async function verifyPassword(password, encodedHash) {
  if (typeof encodedHash !== 'string' || !encodedHash.startsWith('$argon2id$')) {
    return false
  }

  return argon2.verify(encodedHash, password)
}

export { hashPassword, verifyPassword }
