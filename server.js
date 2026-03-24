const express = require('express');
const mysql = require('mysql2/promise');
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');
const nodemailer = require('nodemailer'); 
const crypto = require('crypto'); 

const app = express();
const port = 5000;

// Configuración de Middlewares
app.use(cors());
app.use(bodyParser.json());

// ----------------------------------------------------------------------
// I. CONFIGURACIÓN DE CONEXIÓN A DB
// ----------------------------------------------------------------------

const dbConfig = {
    host: 'localhost',
    user: 'root',
    password: '', 
    database: 'gym_db' 
};

async function getConnection() {
    return await mysql.createConnection(dbConfig);
}

// ----------------------------------------------------------------------
// II. CONFIGURACIÓN DE CORREO (NODEMAILER)
// ----------------------------------------------------------------------

// 🚨 TUS CREDENCIALES
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: 'gymupa2025@gmail.com', 
        pass: 'bpzb rwjq kycy uujv' // Tu App Password
    }
});

// Función para enviar el correo de bienvenida (HTML Decorado)
async function sendWelcomeEmail(recipientEmail, username) {
    const mailOptions = {
        from: 'UPA Fitness <gymupa2025@gmail.com>',
        to: recipientEmail,
        subject: '¡Bienvenido a UPA Fitness!',
        html: `
            <div style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #007bff; border-radius: 10px;">
                <h2 style="color: #007bff;">¡Hola ${username}!</h2>
                <p>Tu cuenta en la plataforma de rutinas personalizadas de UPA Fitness ha sido creada con éxito.</p>
                <p>Ahora puedes iniciar sesión con tu **correo institucional** para generar tu primera rutina basada en tus objetivos físicos.</p>
                <p>¡Mucho éxito en tu entrenamiento!</p>
                <a href="http://localhost:5000" style="display: inline-block; padding: 10px 20px; background-color: #28a745; color: white; text-decoration: none; border-radius: 5px; margin-top: 15px;">
                    Ir al Login
                </a>
                <p style="margin-top: 30px; font-size: 0.8em; color: #777;">Atentamente,<br>Equipo UPA Fitness</p>
            </div>
        `
    };

    try {
        await transporter.sendMail(mailOptions);
        console.log(`[EMAIL] Correo de bienvenida enviado a ${recipientEmail}`);
    } catch (error) {
        console.error(`[EMAIL] Error al enviar correo a ${recipientEmail}:`, error);
    }
}

// ----------------------------------------------------------------------
// III. RUTAS DE AUTENTICACIÓN
// ----------------------------------------------------------------------

// 1. RUTA: REGISTRO DE USUARIO 
app.post('/register', async (req, res) => {
    const { username, password, email } = req.body; 
    let connection;
    
    if (!username || !password || !email) {
        return res.status(400).json({ success: false, message: 'Faltan datos requeridos.' });
    }

    try {
        connection = await getConnection();
        
        const [result] = await connection.execute(
            'INSERT INTO usuarios (nombre, password_hash, correo) VALUES (?, ?, ?)',
            [username, password, email]
        );

        await sendWelcomeEmail(email, username); 

        res.status(201).json({ success: true, message: 'Usuario registrado con éxito.' });

    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ success: false, message: 'El nombre de usuario o email ya existe.' });
        }
        console.error('Error al registrar usuario:', error);
        res.status(500).json({ success: false, message: 'Error interno del servidor.' });
    } finally {
        if (connection) connection.end();
    }
});


// 2. RUTA: LOGIN DE USUARIO 
app.post('/login', async (req, res) => {
    const { username, password } = req.body; 
    let connection;
    
    const emailOrUsername = username; 

    try {
        connection = await getConnection();

        const [rows] = await connection.execute(
            'SELECT id, nombre, password_hash FROM usuarios WHERE nombre = ? OR correo = ?',
            [emailOrUsername, emailOrUsername]
        );

        if (rows.length === 0) {
            return res.status(401).json({ success: false, message: 'Usuario, Correo o Contraseña incorrectos.' });
        }

        const user = rows[0];

        if (user.password_hash !== password) {
            return res.status(401).json({ success: false, message: 'Usuario, Correo o Contraseña incorrectos.' });
        }

        res.status(200).json({ 
            success: true, 
            message: 'Login exitoso.', 
            user_id: user.id,
            user_name: user.nombre
        });

    } catch (error) {
        console.error('Error durante el login:', error);
        res.status(500).json({ success: false, message: 'Error interno del servidor.' });
    } finally {
        if (connection) connection.end();
    }
});


// 3. RUTA: SOLICITAR RECUPERACIÓN DE CONTRASEÑA
app.post('/forgot-password', async (req, res) => {
    const { email } = req.body;
    let connection;

    try {
        connection = await getConnection();

        // 1. Buscar usuario por correo
        const [userRows] = await connection.execute(
            'SELECT id, nombre FROM usuarios WHERE correo = ?',
            [email]
        );

        if (userRows.length === 0) {
            return res.status(200).json({ success: true, message: 'Si el correo existe, se ha enviado un enlace.' });
        }

        const user = userRows[0];
        
        // 2. Generar token y fecha de expiración (ej. 1 hora)
        const token = crypto.randomBytes(32).toString('hex');
        const expirationDate = new Date();
        expirationDate.setHours(expirationDate.getHours() + 1); // Expira en 1 hora

        // 3. Guardar token en la tabla `password_resets`
        await connection.execute(
            'INSERT INTO password_resets (usuario_id, token, fecha_expiracion) VALUES (?, ?, ?)',
            [user.id, token, expirationDate]
        );

        // 4. Enviar correo con el enlace de recuperación
        const resetLink = `http://localhost:5000/reset-password.html?token=${token}`;

        const mailOptions = {
            from: 'UPA Fitness <gymupa2025@gmail.com>',
            to: email,
            subject: 'Recuperación de Contraseña',
            html: `
                <div style="font-family: Arial, sans-serif; padding: 20px;">
                    <h2>Hola ${user.nombre},</h2>
                    <p>Recibimos una solicitud para restablecer tu contraseña. Haz clic en el siguiente enlace para continuar:</p>
                    <a href="${resetLink}" style="display: inline-block; padding: 10px 20px; background-color: #ffc107; color: black; text-decoration: none; border-radius: 5px; margin: 15px 0;">
                        Restablecer Contraseña
                    </a>
                    <p>Este enlace expirará en 1 hora. Si no solicitaste este cambio, ignora este correo.</p>
                </div>
            `
        };
        await transporter.sendMail(mailOptions);
        console.log(`[EMAIL] Enlace de recuperación enviado a ${email}`);

        res.status(200).json({ success: true, message: 'Enlace de recuperación enviado al correo.' });

    } catch (error) {
        console.error('Error en recuperación de contraseña:', error);
        res.status(500).json({ success: false, message: 'Error interno del servidor.' });
    } finally {
        if (connection) connection.end();
    }
});


// 4. RUTA: CAMBIAR CONTRASEÑA CON TOKEN
app.post('/reset-password', async (req, res) => {
    const { token, newPassword } = req.body;
    let connection;

    if (!token || !newPassword) {
        return res.status(400).json({ success: false, message: 'Faltan datos requeridos (token o nueva contraseña).' });
    }

    try {
        connection = await getConnection();

        // 1. Buscar token en la DB y verificar expiración
        const [resetRows] = await connection.execute(
            'SELECT usuario_id FROM password_resets WHERE token = ? AND fecha_expiracion > NOW()',
            [token]
        );

        if (resetRows.length === 0) {
            return res.status(400).json({ success: false, message: 'Token inválido o expirado. Solicita uno nuevo.' });
        }

        const userId = resetRows[0].usuario_id;
        
        // 2. Actualizar la contraseña del usuario
        await connection.execute(
            'UPDATE usuarios SET password_hash = ? WHERE id = ?',
            [newPassword, userId]
        );

        // 3. Eliminar el token usado para que no pueda ser reutilizado
        await connection.execute(
            'DELETE FROM password_resets WHERE token = ?',
            [token]
        );

        res.status(200).json({ success: true, message: 'Contraseña actualizada.' });

    } catch (error) {
        console.error('Error al restablecer contraseña:', error);
        res.status(500).json({ success: false, message: 'Error interno del servidor.' });
    } finally {
        if (connection) connection.end();
    }
});


// ----------------------------------------------------------------------
// IV. RUTAS DE FUNCIONALIDAD (RUTINAS Y NUTRICIÓN)
// ----------------------------------------------------------------------

// 5. RUTA: GENERAR Y GUARDAR RUTINA
app.post('/generate-routine', async (req, res) => {
    const { user_id, respuestas } = req.body;
    let connection;
    
    try {
        if (!user_id || !respuestas || typeof respuestas !== 'object') {
            return res.status(400).json({ success: false, message: 'Datos incompletos o inválidos para generar la rutina.' });
        }

        connection = await getConnection();
        
        const respuestas_json = JSON.stringify(respuestas);
        const prioridades = Array.isArray(respuestas.prioridades) ? respuestas.prioridades.join(', ') : respuestas.prioridades;
        
        // Simulación de generación de rutina
        const rutina_texto = `
            ⭐ ¡Rutina Generada! ⭐
            ------------------------------------------
            Tu Objetivo Principal: ${respuestas.objetivo.replace(/_/g, ' ').toUpperCase()}
            Frecuencia Semanal: ${respuestas.frecuencia} días.
            Tipo de Entrenamiento: ${respuestas.tipo_entrenamiento}.
            Duración de Sesión: ${respuestas.tiempo_sesion} minutos.
            Énfasis en: ${prioridades}.
            
            Nota: Este plan es un borrador. Se recomienda buscar supervisión profesional.
        `;
        
        // Guardar la rutina en la tabla 'rutinas'
        const [result] = await connection.execute(
            'INSERT INTO rutinas (usuario_id, respuestas_quiz, rutina_json) VALUES (?, ?, ?)',
            [user_id, respuestas_json, rutina_texto]
        );

        res.status(200).json({ 
            success: true, 
            message: 'Rutina generada y guardada con éxito.',
            routine_id: result.insertId 
        });

    } catch (error) {
        console.error('Error al generar y guardar rutina:', error);
        res.status(500).json({ success: false, message: 'Error interno del servidor al procesar la rutina.' });
    } finally {
        if (connection) connection.end();
    }
});


// 6. RUTA: OBTENER LA ÚLTIMA RUTINA DEL USUARIO (para el Dashboard)
app.get('/get-routine/:userId', async (req, res) => {
    const userId = req.params.userId;
    let connection;
    try {
        connection = await getConnection();
        
        const [rows] = await connection.execute(
            'SELECT * FROM rutinas WHERE usuario_id = ? ORDER BY fecha_creacion DESC LIMIT 1',
            [userId]
        );

        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'No se encontró una rutina para este usuario.' });
        }
        res.status(200).json({ success: true, rutina: rows[0] });

    } catch (error) {
        console.error('Error al obtener la rutina:', error);
        res.status(500).json({ success: false, message: 'Error interno del servidor al obtener la rutina.' });
    } finally {
        if (connection) connection.end();
    }
});


// 7. RUTA: OBTENER TODAS LAS RUTINAS DEL USUARIO (NUEVA API para routine_history.html)
app.get('/get-all-routines/:userId', async (req, res) => {
    const userId = req.params.userId;
    let connection;
    try {
        connection = await getConnection();
        
        const [rows] = await connection.execute(
            'SELECT id, fecha_creacion, rutina_json FROM rutinas WHERE usuario_id = ? ORDER BY fecha_creacion DESC',
            [userId]
        );

        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'No se encontraron rutinas para este usuario.', routines: [] });
        }

        res.status(200).json({ 
            success: true, 
            message: 'Historial de rutinas obtenido con éxito.', 
            routines: rows
        });

    } catch (error) {
        console.error('Error al obtener el historial de rutinas:', error);
        res.status(500).json({ success: false, message: 'Error interno del servidor al obtener las rutinas.' });
    } finally {
        if (connection) connection.end();
    }
});


// 8. RUTA: REGISTRAR UNA COMIDA 
app.post('/log-food', async (req, res) => {
    const { user_id, tipo, descripcion, calorias } = req.body;
    let connection;

    if (!user_id || !tipo || !descripcion || !calorias) {
        return res.status(400).json({ success: false, message: 'Faltan datos requeridos.' });
    }

    try {
        connection = await getConnection();
        
        const [result] = await connection.execute(
            'INSERT INTO comidas (usuario_id, tipo, descripcion, calorias) VALUES (?, ?, ?, ?)',
            [user_id, tipo, descripcion, calorias]
        );

        res.status(200).json({ 
            success: true, 
            message: 'Registro de comida guardado.',
            log_id: result.insertId 
        });

    } catch (error) {
        console.error('Error al guardar registro de comida:', error);
        res.status(500).json({ success: false, message: 'Error interno del servidor al guardar la comida.' });
    } finally {
        if (connection) connection.end();
    }
});


// 9. RUTA: OBTENER REGISTROS DE COMIDA DEL DÍA ACTUAL (Resumen Dashboard)
app.get('/get-daily-food/:userId', async (req, res) => {
    const userId = req.params.userId;
    let connection;
    try {
        connection = await getConnection();
        
        const [rows] = await connection.execute(
            'SELECT tipo, descripcion, calorias, fecha_registro FROM comidas WHERE usuario_id = ? AND DATE(fecha_registro) = CURDATE() ORDER BY fecha_registro ASC',
            [userId]
        );

        if (rows.length === 0) {
            return res.status(200).json({ success: true, message: 'No hay registros de comida para hoy.', meals: [] });
        }
        
        const totalCalories = rows.reduce((sum, meal) => sum + meal.calorias, 0);

        res.status(200).json({ 
            success: true, 
            message: 'Registros de comida obtenidos con éxito.', 
            meals: rows,
            totalCalories: totalCalories
        });

    } catch (error) {
        console.error('Error al obtener registros diarios de comida:', error);
        res.status(500).json({ success: false, message: 'Error interno del servidor al obtener la comida.' });
    } finally {
        if (connection) connection.end();
    }
});

// 10. RUTA: OBTENER HISTORIAL COMPLETO DE COMIDA (food_history.html)
app.get('/get-food-history/:userId', async (req, res) => {
    const userId = req.params.userId;
    let connection;
    try {
        connection = await getConnection();
        
        const [rows] = await connection.execute(
            'SELECT tipo, descripcion, calorias, fecha_registro FROM comidas WHERE usuario_id = ? ORDER BY fecha_registro DESC',
            [userId]
        );

        res.status(200).json({ 
            success: true, 
            message: 'Historial de comida obtenido con éxito.', 
            meals: rows
        });

    } catch (error) {
        console.error('Error al obtener el historial de comida:', error);
        res.status(500).json({ success: false, message: 'Error interno del servidor.' });
    } finally {
        if (connection) connection.end();
    }
});


// ----------------------------------------------------------------------
// V. SERVIR ARCHIVOS ESTÁTICOS Y ENLACES (RUTAS HTML)
// ----------------------------------------------------------------------

app.use(express.static(path.join(__dirname, '')));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'login.html')); 
});

app.get('/register.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'register.html'));
});

app.get('/dashboard.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'dashboard.html')); 
});

app.get('/create_routine.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'create_routine.html'));
});

app.get('/registrar_comida.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'registrar_comida.html')); 
});

// Rutas de Seguridad
app.get('/recuperar_password.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'recuperar_password.html')); 
});
app.get('/reset-password.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'reset-password.html')); 
});

// Rutas de Historial
app.get('/food_history.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'food_history.html')); 
});
app.get('/routine_history.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'routine_history.html')); 
});


// ----------------------------------------------------------------------
// VI. INICIO Y PRUEBA DE CONEXIÓN
// ----------------------------------------------------------------------

async function testDatabaseConnection() {
    let connection;
    try {
        connection = await getConnection();
        console.log(`🟢 ¡Conexión a MySQL exitosa! Base de datos 'gym_db' lista.`);
    } catch (error) {
        console.error(`🔴 ERROR DE CONEXIÓN A MYSQL: Asegúrate que XAMPP/MySQL está corriendo.`);
        console.error(`Detalles del error:`, error.message);
    } finally {
        if (connection) connection.end();
    }
}

app.listen(port, () => {
    console.log(`🚀 Servidor Express funcionando en http://localhost:${port}`);
    console.log('------------------------------------------------------');
    testDatabaseConnection(); 
});