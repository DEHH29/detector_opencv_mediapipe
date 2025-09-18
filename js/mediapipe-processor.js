export class MediaPipeProcessor {
    constructor(onResultsCallback) {
        this.faceMesh = null;
        this.onResultsCallback = onResultsCallback;
    }

    async init() {
        console.log("Inicializando MediaPipe Processor...");
        try {
            this.faceMesh = new FaceMesh({
                locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`
            });

            this.faceMesh.setOptions({
                maxNumFaces: 1,
                refineLandmarks: true, // ¡Clave para la precisión de los ojos y labios!
                minDetectionConfidence: 0.5,
                minTrackingConfidence: 0.5
            });

            this.faceMesh.onResults(this.onResultsCallback);
            await this.faceMesh.initialize();
            console.log("MediaPipe Face Mesh inicializado.");
            return true;
        } catch (error) {
            console.error("Error al inicializar MediaPipe:", error);
            return false;
        }
    }

    async send(videoElement) {
        if (this.faceMesh) {
            await this.faceMesh.send({ image: videoElement });
        }
    }
}