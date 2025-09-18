// js/expression-detector.js (CORREGIDO)

export class ExpressionDetector {
    constructor() {
        this.blinks = 0;
        this.mouthOpenings = 0;
        this.eyebrowRaises = 0;

        this.lastRatios = { avgEAR: 0, mar: 0, browRatio: 0 };

        // Lógica de fiabilidad
        this.blinkFrameCounter = 0;
        this.isEyeClosed = false;
        this.BLINK_FRAMES_THRESHOLD = 2;

        this.mouthOpenCounter = 0;
        this.isMouthOpen = false;
        this.MOUTH_OPEN_FRAMES_THRESHOLD = 3;

        this.eyebrowRaiseCounter = 0;
        this.areEyebrowsRaised = false;
        this.EYEBROW_RAISE_FRAMES_THRESHOLD = 3;
    }

    getDistance(p1, p2) {
        // Añadimos una comprobación para evitar el error si los puntos no existen
        if (!p1 || !p2) return 0;
        return Math.sqrt((p1.x - p2.x) ** 2 + (p1.y - p2.y) ** 2 + (p1.z - p2.z) ** 2);
    }

    // --- FUNCIÓN CORREGIDA ---
    // Ahora acepta los índices específicos para cada ojo
    getEyeAspectRatio(landmarks, eyeIndices) {
        const p1 = landmarks[eyeIndices[0]];
        const p2 = landmarks[eyeIndices[1]];
        const p3 = landmarks[eyeIndices[2]];
        const p4 = landmarks[eyeIndices[3]];
        const verticalDist = this.getDistance(p1, p2);
        const horizontalDist = this.getDistance(p3, p4);
        if (horizontalDist === 0) return 0;
        return verticalDist / horizontalDist;
    }
    
    // ... (getMouthAspectRatio y getEyebrowAspectRatio sin cambios)
    getEyeAspectRatio(eyeLandmarks) {
        const p1 = eyeLandmarks[159]; // Vertical
        const p2 = eyeLandmarks[145]; // Vertical
        const p3 = eyeLandmarks[33];  // Horizontal
        const p4 = eyeLandmarks[133]; // Horizontal
        const verticalDist = this.getDistance(p1, p2);
        const horizontalDist = this.getDistance(p3, p4);
        return verticalDist / horizontalDist;
    }

    getMouthAspectRatio(landmarks) {
        const p1 = landmarks[13]; // Labio superior
        const p2 = landmarks[14]; // Labio inferior
        const p3 = landmarks[78]; // Comisura izq
        const p4 = landmarks[308]; // Comisura der
        const verticalDist = this.getDistance(p1, p2);
        const horizontalDist = this.getDistance(p3, p4);
        return verticalDist / horizontalDist;
    }
    
    getEyebrowAspectRatio(landmarks) {
        // Distancia entre la parte superior del ojo y la ceja
        const leftBrow = landmarks[105];
        const leftEyeTop = landmarks[159];
        const rightBrow = landmarks[334];
        const rightEyeTop = landmarks[386];

        const leftDist = this.getDistance(leftBrow, leftEyeTop);
        const rightDist = this.getDistance(rightBrow, rightEyeTop);
        
        // Normalizar por la distancia entre los ojos para hacerlo independiente de la escala
        const eyeDist = this.getDistance(landmarks[33], landmarks[263]);
        
        return ((leftDist + rightDist) / 2) / eyeDist;
    }


    // --- FUNCIÓN detect() REESCRITA Y CORREGIDA ---
    detect(options) {
        const { landmarks, thresholds } = options;

        // Correct MediaPipe indices for eye landmarks
        const LEFT_EYE_INDICES =  [159, 145, 33, 133]; // [vertical_top, vertical_bottom, horizontal_left, horizontal_right]
        const RIGHT_EYE_INDICES = [386, 374, 362, 263];

        // 1. Calculate ratios using the correct indices
        const leftEAR = this.getEyeAspectRatio(landmarks, LEFT_EYE_INDICES);
        const rightEAR = this.getEyeAspectRatio(landmarks, RIGHT_EYE_INDICES);
        
        // Ensure both EAR values are valid numbers before averaging
        const avgEAR = (leftEAR && rightEAR) ? (leftEAR + rightEAR) / 2.0 : 0;
        
        const mar = this.getMouthAspectRatio(landmarks);
        const browRatio = this.getEyebrowAspectRatio(landmarks);

        // Store the latest valid ratios
        this.lastRatios = { avgEAR, mar, browRatio };
        
        // 2. Detection logic for Blinking
        if (avgEAR < thresholds.blink && avgEAR > 0) { // Check avgEAR > 0 to avoid false positives on init
            this.blinkFrameCounter++;
        } else {
            if (this.blinkFrameCounter >= this.BLINK_FRAMES_THRESHOLD) {
                this.blinks++;
            }
            this.blinkFrameCounter = 0;
        }

        // 3. Detection logic for Mouth Opening
        if (mar > thresholds.mouth) {
            this.mouthOpenCounter++;
        } else {
            this.mouthOpenCounter = 0;
            this.isMouthOpen = false; // Reset state when mouth is closed
        }

        if (this.mouthOpenCounter >= this.MOUTH_OPEN_FRAMES_THRESHOLD && !this.isMouthOpen) {
            this.mouthOpenings++;
            this.isMouthOpen = true; // Set state to prevent recounting
        }
        
        // 4. Detection logic for Eyebrow Raising
        if (browRatio > thresholds.brow) {
            this.eyebrowRaiseCounter++;
        } else {
            this.eyebrowRaiseCounter = 0;
            this.areEyebrowsRaised = false; // Reset state
        }

        if (this.eyebrowRaiseCounter >= this.EYEBROW_RAISE_FRAMES_THRESHOLD && !this.areEyebrowsRaised) {
            this.eyebrowRaises++;
            this.areEyebrowsRaised = true; // Set state
        }

        // 5. Return results
        return {
            counts: {
                blinks: this.blinks,
                mouthOpenings: this.mouthOpenings,
                eyebrowRaises: this.eyebrowRaises
            },
            ratios: this.lastRatios
        };
    }

    getLastRatios() {
        return this.lastRatios;
    }

    // --- MÉTODO reset() COMPLETO Y CORREGIDO ---
    reset() {
        // Reiniciar los contadores principales
        this.blinks = 0;
        this.mouthOpenings = 0;
        this.eyebrowRaises = 0;

        // Reiniciar los ratios guardados
        this.lastRatios = { avgEAR: 0, mar: 0, browRatio: 0 };

        // ¡MUY IMPORTANTE! Reiniciar las variables de estado y contadores de frames
        this.blinkFrameCounter = 0;
        this.isEyeClosed = false;

        this.mouthOpenCounter = 0;
        this.isMouthOpen = false;

        this.eyebrowRaiseCounter = 0;
        this.areEyebrowsRaised = false;

        console.log("Contadores y estado del detector reiniciados.");
    }
}