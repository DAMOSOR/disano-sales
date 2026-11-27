/** Traduce los códigos de error de Firebase Auth a mensajes claros. */
export function mensajeErrorAuth(codigo: string): string {
  switch (codigo) {
    case 'auth/invalid-email':
      return 'El email no es válido.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email o contraseña incorrectos.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos. Espera unos minutos.';
    case 'auth/network-request-failed':
      return 'Sin conexión. Revisa tu red.';
    default:
      return 'No se ha podido iniciar sesión.';
  }
}
