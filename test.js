import supabase from './supabaseClient.js'

async function insertar() {
  const { data, error } = await supabase
    .from('usuarios')
    .insert([
      {
        nombre: 'NuevoUsuario',
        password_hash: '12345',
        correo: 'nuevo@email.com'
      }
    ])

  console.log('INSERT:', data)
  console.log('ERROR:', error)
}

insertar()