// dashboard.js

document.addEventListener('DOMContentLoaded', async () => {
    // ⚠️ ATENCIÓN: Asegúrate de que tu login.js guarde 'user_name' y 'user_id'
    const userId = localStorage.getItem('user_id');
    const userName = localStorage.getItem('user_name'); 
    
    // IDs del menu.html
    const welcomeMessage = document.getElementById('welcome-message');
    const routineContainer = document.getElementById('routine-container');
    const logoutButton = document.getElementById('logout-button');

    // 1. VERIFICAR SESIÓN
    if (!userId || !userName) {
        // No hay ID, forzamos a loguear
        alert('Sesión expirada o no iniciada.');
        window.location.href = 'login.html';
        return;
    }

    // 2. MENSAJE DE BIENVENIDA
    if (welcomeMessage) {
        welcomeMessage.textContent = `Bienvenido(a), ${userName}!`;
    }

    // 3. FUNCIÓN CERRAR SESIÓN
    if (logoutButton) {
        logoutButton.addEventListener('click', () => {
            localStorage.removeItem('user_id');
            localStorage.removeItem('user_name');
            window.location.href = 'login.html';
        });
    }

    // Si el contenedor no existe, detenemos la carga de rutina.
    if (!routineContainer) return;
    
    // Mostramos el estado inicial de carga
    routineContainer.innerHTML = '<p>Cargando tu rutina desde el servidor...</p>';
    
    // 4. CARGAR RUTINA DESDE EL SERVIDOR
    try {
        // Llama a la nueva API /get-routine/:userId en tu server.js
        const response = await fetch(`http://localhost:5000/get-routine/${userId}`);
        
        if (!response.ok) {
             // Esto captura el 404 de "No se encontró rutina" o cualquier otro error HTTP
            const errorText = await response.text();
            console.error('Error HTTP al cargar rutina:', response.status, errorText);

            if (response.status === 404) {
                 // Respuesta si el usuario aún no ha generado ninguna rutina
                 routineContainer.innerHTML = `
                    <p class="text-info">¡Hola ${userName}! No tienes una rutina activa. Genera una ahora mismo:</p>
                    <a href="crear_rutina.html" class="btn btn-primary btn-lg">Generar mi Primera Rutina</a>
                `;
            } else {
                 routineContainer.innerHTML = '<p class="text-danger">⚠️ Error del servidor al obtener la rutina.</p>';
            }
            return;
        }

        const data = await response.json();

        if (data.success && data.rutina) {
            const rutina = data.rutina;
            
            // Convertimos las respuestas del quiz de JSON string a objeto
            let quizRespuestas = JSON.parse(rutina.respuestas_quiz);
            
            const prioridades = Array.isArray(quizRespuestas.prioridades) 
                                ? quizRespuestas.prioridades.join(', ') 
                                : quizRespuestas.prioridades;
            
            // Inyectamos la rutina en el HTML
            routineContainer.innerHTML = `
                <h2>Tu Última Rutina Generada</h2>
                <p><strong>Generada el:</strong> ${new Date(rutina.fecha_creacion).toLocaleDateString()}</p>
                
                <hr>
                
                <h3>Instrucciones de la Rutina:</h3>
                <pre class="bg-light p-3 border">${rutina.rutina_json}</pre>
                
                <hr>
                
                <h4>Resumen del Perfil Usado:</h4>
                <ul>
                    <li><strong>Objetivo:</strong> ${quizRespuestas.objetivo}</li>
                    <li><strong>Frecuencia:</strong> ${quizRespuestas.frecuencia} días</li>
                    <li><strong>Prioridades:</strong> ${prioridades}</li>
                    <li><strong>Equipamiento:</strong> ${quizRespuestas.equipamiento}</li>
                </ul>
            `;
            
        } 

    } catch (error) {
        console.error('Fallo de red al cargar la rutina:', error);
        routineContainer.innerHTML = '<p class="text-danger">⚠️ Error de conexión al cargar datos. Asegúrate de que Node.js está corriendo.</p>';
    }
});