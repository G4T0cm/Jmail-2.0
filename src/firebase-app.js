import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { 
    getAuth, 
    createUserWithEmailAndPassword, 
    signInWithEmailAndPassword, 
    signOut, 
    onAuthStateChanged 
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { 
    getFirestore, 
    collection, 
    addDoc, 
    query, 
    where, 
    orderBy, 
    onSnapshot,
    serverTimestamp 
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

// ⚠️ REEMPLAZA ESTO CON TUS PROPIAS CREDENCIALES DE LA CONSOLA DE FIREBASE
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyBfWPti-4BCMroSGvac4v83qTcHlhaMwCk",
  authDomain: "jmail2.firebaseapp.com",
  projectId: "jmail2",
  storageBucket: "jmail2.firebasestorage.app",
  messagingSenderId: "1063551178106",
  appId: "1:1063551178106:web:4e91e2c10e78bf15ed32c3",
  measurementId: "G-REY8WSFYG9"
};

// Inicializar servicios
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let unsubscribeMails = null; // Guardar el listener en tiempo real de Firestore

// ==========================================
// 1. MANEJO DE RUTAS Y SESIONES
// ==========================================
onAuthStateChanged(auth, (user) => {
    const currentPath = window.location.pathname;
    
    if (user) {
        // Si está logueado y está en Login o Registro, mandarlo al Home
        if (currentPath.endsWith("index.html") || currentPath.endsWith("regist.html") || currentPath === "/") {
            window.location.href = "home.html";
        }
        // Si está en el Home, configurar la interfaz
        if (currentPath.endsWith("home.html")) {
            document.getElementById("userDisplayEmail").innerText = user.email;
            escucharCorreos(user.email, "recibidos"); // Por defecto carga la bandeja de entrada
        }
    } else {
        // Si NO está logueado y trata de ver el Home, mandarlo al Login protegido
        if (currentPath.endsWith("home.html")) {
            window.location.href = "index.html";
        }
    }
});

// ==========================================
// 2. AUTENTICACIÓN (LOGIN Y REGISTRO)
// ==========================================
const loginForm = document.getElementById("loginForm");
if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const email = document.getElementById("email").value;
        const password = document.getElementById("password").value;
        try {
            await signInWithEmailAndPassword(auth, email, password);
            window.location.href = "home.html";
        } catch (error) {
            alert("Error al iniciar sesión: " + error.message);
        }
    });
}

const registerForm = document.getElementById("registerForm");
if (registerForm) {
    registerForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const email = document.getElementById("regEmail").value;
        const password = document.getElementById("regPassword").value;
        try {
            await createUserWithEmailAndPassword(auth, email, password);
            alert("Cuenta creada con éxito.");
            window.location.href = "home.html";
        } catch (error) {
            alert("Error en el registro: " + error.message);
        }
    });
}

const logoutBtn = document.getElementById("logoutBtn");
if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
        signOut(auth).then(() => {
            window.location.href = "index.html";
        });
    });
}

// ==========================================
// 3. CONTROL DE LA INTERFAZ DE CORREOS (HOME)
// ==========================================
if (window.location.pathname.endsWith("home.html")) {
    const composeModal = document.getElementById("composeModal");
    const btnNewMail = document.getElementById("btnNewMail");
    const btnCancelCompose = document.getElementById("btnCancelCompose");
    const sendMailForm = document.getElementById("sendMailForm");
    const navInbox = document.getElementById("navInbox");
    const navSent = document.getElementById("navSent");
    const boxTitle = document.getElementById("boxTitle");

    // Abrir/Cerrar Modal de redactar
    btnNewMail.addEventListener("click", () => composeModal.classList.remove("hidden"));
    btnCancelCompose.addEventListener("click", () => composeModal.classList.add("hidden"));

    // Enviar correo (Guardar documento en Firestore)
    sendMailForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const to = document.getElementById("mailTo").value;
        const subject = document.getElementById("mailSubject").value;
        const message = document.getElementById("mailMessage").value;
        const from = auth.currentUser.email;

        try {
            await addDoc(collection(db, "mails"), {
                from: from,
                to: to,
                subject: subject,
                message: message,
                timestamp: serverTimestamp()
            });
            alert("¡Mensaje enviado!");
            sendMailForm.reset();
            composeModal.classList.add("hidden");
        } catch (error) {
            alert("Error al enviar el correo: " + error.message);
        }
    });

    // Filtros de navegación (Bandeja de Entrada vs Enviados)
    navInbox.addEventListener("click", () => {
        navInbox.classList.add("active");
        navSent.classList.remove("active");
        boxTitle.innerText = "Bandeja de Entrada";
        escucharCorreos(auth.currentUser.email, "recibidos");
    });

    navSent.addEventListener("click", () => {
        navSent.classList.add("active");
        navInbox.classList.remove("active");
        boxTitle.innerText = "Enviados";
        escucharCorreos(auth.currentUser.email, "enviados");
    });
}

// ==========================================
// 4. LEER CORREOS DESDE FIRESTORE (TIEMPO REAL)
// ==========================================
function escucharCorreos(userEmail, tipo) {
    if (unsubscribeMails) unsubscribeMails(); // Cancelar suscripción previa para no duplicar datos

    const mailsRef = collection(db, "mails");
    let q;

    // Generar la consulta según la sección
    if (tipo === "recibidos") {
        q = query(mailsRef, where("to", "==", userEmail), orderBy("timestamp", "desc"));
    } else {
        q = query(mailsRef, where("from", "==", userEmail), orderBy("timestamp", "desc"));
    }

    const container = document.getElementById("mailListContainer");

    // Escucha en tiempo real de Firestore
    unsubscribeMails = onSnapshot(q, (snapshot) => {
        container.innerHTML = "";
        
        if (snapshot.empty) {
            container.innerHTML = `<p class="no-mails">No hay mensajes en esta carpeta.</p>`;
            return;
        }

        snapshot.forEach((doc) => {
            const mail = doc.data();
            const date = mail.timestamp ? new Date(mail.timestamp.seconds * 1000).toLocaleDateString() : "...";
            
            const mailItem = document.createElement("div");
            mailItem.className = "mail-item";
            mailItem.innerHTML = `
                <div class="mail-sender">${tipo === "recibidos" ? 'De: ' + mail.from : 'Para: ' + mail.to}</div>
                <div class="mail-subject"><strong>${mail.subject}</strong> - ${mail.message.substring(0, 50)}...</div>
                <div class="mail-date">${date}</div>
            `;
            container.appendChild(mailItem);
        });
    }, (error) => {
        console.error("Error en Firestore Listener: ", error);
        // Si sale un error de índice, Firestore te dará un enlace en la consola de tu navegador. 
        // Solo hazle click para generar el índice automático y solucionarlo.
    });
}