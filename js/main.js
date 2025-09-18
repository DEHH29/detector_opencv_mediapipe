import { OpenCVProcessor } from './opencv-processor.js';
import { MediaPipeProcessor } from './mediapipe-processor.js';
import { ExpressionDetector } from './expression-detector.js';

// --- Elementos del DOM ---
const videoElement = document.getElementById('video');
const outputCanvas = document.getElementById('outputCanvas');
const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const resetBtn = document.getElementById('resetBtn');
const loadingOverlay = document.getElementById('loadingOverlay');
const statusEl = document.getElementById('status');
const blinkCountEl = document.getElementById('blinkCount');
const mouthCountEl = document.getElementById('mouthCount');
const eyebrowCountEl = document.getElementById('eyebrowCount');
const calibrateBtn = document.getElementById('calibrateBtn');
const calibrationOverlay = document.getElementById('calibrationOverlay');
const blinkThresholdValue = document.getElementById('blinkThresholdValue');
const mouthThresholdValue = document.getElementById('mouthThresholdValue');
const browThresholdValue = document.getElementById('browThresholdValue');
const blinkThresholdSlider = document.getElementById('blinkThreshold');
const mouthThresholdSlider = document.getElementById('mouthThreshold');
const browThresholdSlider = document.getElementById('browThreshold');

let animationFrameId;
let stream;
let isRunning = false;

// --- Instancias de Módulos ---
const opencvProcessor = new OpenCVProcessor();
const expressionDetector = new ExpressionDetector();
const mediaPipeProcessor = new MediaPipeProcessor(onMediaPipeResults);

// --- PUNTO DE ENTRADA ÚNICO Y CORRECTO ---
// Espera a que la ventana y todos los scripts estén cargados
window.addEventListener('load', async () => {
    try {
        // Primero, inicializamos el procesador de OpenCV.
        // Esto es crucial para que 'this.canvasContext' se defina.
        const opencvReady = await opencvProcessor.init(
            'models/haarcascade_frontalface_default.xml',
            outputCanvas
        );
        
        // Luego, inicializamos MediaPipe
        const mediapipeReady = await mediaPipeProcessor.init();

        if (opencvReady && mediapipeReady) {
            loadingOverlay.style.display = 'none';
            statusEl.textContent = 'Listo para iniciar';
            startBtn.disabled = false;
        } else {
            statusEl.textContent = 'Error al cargar los modelos.';
            alert('No se pudieron cargar los modelos de IA.');
        }

    } catch (error) {
        console.error("Error fatal durante la inicialización:", error);
        statusEl.textContent = 'Error fatal en la inicialización.';
        alert("Ocurrió un error grave al cargar los componentes. Revisa la consola.");
    }
});


// --- Lógica Principal y Callbacks ---

function onMediaPipeResults(results) {
    opencvProcessor.drawMediaPipeLandmarks(results.multiFaceLandmarks);

    if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
        const landmarks = results.multiFaceLandmarks[0];
        
        const thresholds = {
            blink: blinkThresholdSlider.value,
            mouth: mouthThresholdSlider.value,
            brow: browThresholdSlider.value
        };
        const detectionResult = expressionDetector.detect({ landmarks, thresholds });
        
        blinkCountEl.textContent = detectionResult.counts.blinks;
        mouthCountEl.textContent = detectionResult.counts.mouthOpenings;
        eyebrowCountEl.textContent = detectionResult.counts.eyebrowRaises;
        
        opencvProcessor.drawFeedbackVisuals({
            ear: detectionResult.ratios.avgEAR,
            mar: detectionResult.ratios.mar,
            browRatio: detectionResult.ratios.browRatio,
            thresholds: thresholds
        });
    }
}

async function detectionLoop() {
    if (!isRunning) return;

    // La función processFrame ahora lo hace todo: filtro, dibujado y detección.
    // Solo nos devuelve si encontró un rostro o no.
    const faceFound = opencvProcessor.processFrame(videoElement);

    // Si se encontró un rostro, delegamos a MediaPipe.
    if (faceFound) {
        await mediaPipeProcessor.send(videoElement);
    }

    // Ya no necesitamos llamar a drawFaceRectangle aquí.
    animationFrameId = requestAnimationFrame(detectionLoop);
}

async function startDetection() {
    if (isRunning) return;

    try {
        statusEl.textContent = 'Iniciando cámara...';
        stream = await navigator.mediaDevices.getUserMedia({
            video: { width: 640, height: 480 }
        });
        videoElement.srcObject = stream;
        
        await new Promise((resolve) => {
            videoElement.onloadedmetadata = () => resolve();
        });

        outputCanvas.width = videoElement.videoWidth;
        outputCanvas.height = videoElement.videoHeight;
        
        opencvProcessor.setupMatrices(outputCanvas.width, outputCanvas.height);
        
        isRunning = true;
        
        startBtn.disabled = true;
        stopBtn.disabled = false;
        calibrateBtn.disabled = false;
        statusEl.textContent = 'Detección en curso...';
        
        detectionLoop();

    } catch (error) {
        console.error("Error al iniciar la cámara:", error);
        statusEl.textContent = 'Error: No se pudo acceder a la cámara.';
        alert('No se pudo acceder a la cámara. Por favor, revisa los permisos.');
    }
}

function stopDetection() {
    if (!isRunning) return;
    
    isRunning = false;
    cancelAnimationFrame(animationFrameId);
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
    }
    
    startBtn.disabled = false;
    stopBtn.disabled = true;
    calibrateBtn.disabled = true;
    statusEl.textContent = 'Detenido';
}

async function calibrate() {
    if (!isRunning) return;

    const showMessage = (msg, duration) => {
        return new Promise(resolve => {
            calibrationOverlay.textContent = msg;
            calibrationOverlay.style.display = 'flex';
            setTimeout(() => {
                if(msg !== '¡Calibración completada!') {
                    calibrationOverlay.style.display = 'none';
                }
                resolve();
            }, duration);
        });
    };
    
    await showMessage('Prepárate... Mantén un rostro neutro y mira a la cámara.', 3000);
    
    let neutralEARs = [], neutralMARs = [], neutralBrows = [];
    calibrationOverlay.textContent = 'Grabando rostro neutro...';
    calibrationOverlay.style.display = 'flex';
    for (let i = 0; i < 30; i++) {
        const ratios = expressionDetector.getLastRatios();
        neutralEARs.push(ratios.avgEAR);
        neutralMARs.push(ratios.mar);
        neutralBrows.push(ratios.browRatio);
        await new Promise(r => setTimeout(r, 50));
    }
    const avgNeutralEAR = neutralEARs.reduce((a, b) => a + b, 0) / neutralEARs.length;
    const avgNeutralMAR = neutralMARs.reduce((a, b) => a + b, 0) / neutralMARs.length;
    const avgNeutralBrow = neutralBrows.reduce((a, b) => a + b, 0) / neutralBrows.length;

    await showMessage('Ahora, parpadea lentamente 3 veces.', 3000);
    let minBlinkEARs = [];
    calibrationOverlay.textContent = 'Grabando parpadeos...';
    calibrationOverlay.style.display = 'flex';
     for (let i = 0; i < 60; i++) {
        minBlinkEARs.push(expressionDetector.getLastRatios().avgEAR);
        await new Promise(r => setTimeout(r, 50));
    }
    const minEAR = Math.min(...minBlinkEARs);
    
    const newBlinkThreshold = minEAR + (avgNeutralEAR - minEAR) * 0.75;
    const newMouthThreshold = avgNeutralMAR * 3.5;
    const newBrowThreshold = avgNeutralBrow * 1.35;

    blinkThresholdSlider.value = newBlinkThreshold.toFixed(2);
    mouthThresholdSlider.value = newMouthThreshold.toFixed(2);
    browThresholdSlider.value = newBrowThreshold.toFixed(2);
    updateSliderValues();
    
    await showMessage('¡Calibración completada!', 2000);
    calibrationOverlay.style.display = 'none';
}


function resetCounts() {
    expressionDetector.reset();
    blinkCountEl.textContent = '0';
    mouthCountEl.textContent = '0';
    eyebrowCountEl.textContent = '0';
}

function updateSliderValues() {
    blinkThresholdValue.textContent = Number(blinkThresholdSlider.value).toFixed(2);
    mouthThresholdValue.textContent = Number(mouthThresholdSlider.value).toFixed(2);
    browThresholdValue.textContent = Number(browThresholdSlider.value).toFixed(2);
}

// --- REGISTRO DE EVENT LISTENERS ---
startBtn.addEventListener('click', startDetection);
stopBtn.addEventListener('click', stopDetection);
resetBtn.addEventListener('click', resetCounts);
calibrateBtn.addEventListener('click', calibrate);
blinkThresholdSlider.addEventListener('input', updateSliderValues);
mouthThresholdSlider.addEventListener('input', updateSliderValues);
browThresholdSlider.addEventListener('input', updateSliderValues);
updateSliderValues();

// Smooth scrolling for navbar links
document.querySelectorAll('a.nav-link').forEach(anchor => {
    anchor.addEventListener('click', function(e) {
        e.preventDefault();
        const targetId = this.getAttribute('href');
        const targetElement = document.querySelector(targetId);
            
        if (targetElement) {
            window.scrollTo({
                top: targetElement.offsetTop - 70,
                behavior: 'smooth'
            });
        }
    });
});