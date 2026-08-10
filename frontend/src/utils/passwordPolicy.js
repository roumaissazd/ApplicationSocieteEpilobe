export const PASSWORD_PATTERN = '^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[*@\\-+=]).{7,}$'
const PASSWORD_REGEX = new RegExp(PASSWORD_PATTERN)

export const PASSWORD_MESSAGE =
  'Le mot de passe doit contenir au moins 7 caractères, une minuscule, une majuscule, un chiffre et un caractère spécial (* @ - + =).'

export function estMotDePasseValide(motDePasse) {
  return typeof motDePasse === 'string' && PASSWORD_REGEX.test(motDePasse)
}
