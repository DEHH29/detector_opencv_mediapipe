// js/opencv-processor.js (COMPLETO Y CORREGIDO)

export class OpenCVProcessor {
    constructor() {
        this.faceCascade = null;
        this.src = null;
        this.gray = null;
        this.canvasContext = null;
        this.canvasElement = null;
    }

    async init(cascadePath, canvasElement) {
        this.canvasElement = canvasElement;
        this.canvasContext = this.canvasElement.getContext('2d', { willReadFrequently: true });
        
        console.log("Inicializando OpenCV Processor...");
        try {
            await this.createFileFromUrl('face_cascade.xml', cascadePath);
            this.faceCascade = new cv.CascadeClassifier();
            const loadResult = this.faceCascade.load('face_cascade.xml');
            console.log('Clasificador de rostros cargado:', loadResult);
            return loadResult;
        } catch (error) {
            console.error("Error al cargar el clasificador de OpenCV:", error);
            return false;
        }
    }

    setupMatrices(width, height) {
        if (this.src) this.src.delete();
        if (this.gray) this.gray.delete();

        this.src = new cv.Mat(height, width, cv.CV_8UC4);
        this.gray = new cv.Mat(height, width, cv.CV_8UC1);
        console.log(`Matrices de OpenCV configuradas a ${width}x${height}`);
    }

    // --- FUNCIÓN UNIFICADA Y CORREGIDA ---
    processFrame(videoElement) {
        // 1. Capturar el frame actual y convertirlo a escala de grises
        this.canvasContext.drawImage(videoElement, 0, 0, this.canvasElement.width, this.canvasElement.height);
        const imageData = this.canvasContext.getImageData(0, 0, this.canvasElement.width, this.canvasElement.height);
        this.src.data.set(imageData.data);
        cv.cvtColor(this.src, this.gray, cv.COLOR_RGBA2GRAY);

        // 2. Detectar rostros en la imagen gris
        let faces = new cv.RectVector();
        this.faceCascade.detectMultiScale(this.gray, faces, 1.1, 3, 0);
        
        // 3. Preparar la imagen de salida. La convertimos de nuevo a color (desde el gris)
        // para poder dibujar un recuadro verde sobre ella.
        cv.cvtColor(this.gray, this.src, cv.COLOR_GRAY2RGBA);

        const faceFound = faces.size() > 0;
        if (faceFound) {
            // 4. Si se encontró un rostro, dibujar el recuadro verde sobre la imagen (ahora RGBA)
            const rect = faces.get(0);
            let point1 = new cv.Point(rect.x, rect.y);
            let point2 = new cv.Point(rect.x + rect.width, rect.y + rect.height);
            cv.rectangle(this.src, point1, point2, [0, 255, 0, 255], 2);
        }

        // 5. Mostrar el resultado final (filtro gris + recuadro) en el canvas
        cv.imshow(this.canvasElement, this.src);

        // Limpiar memoria
        faces.delete();
        
        // 6. Devolver si se encontró un rostro o no
        return faceFound;
    }

    drawMediaPipeLandmarks(multiFaceLandmarks) {
        if (multiFaceLandmarks) {
            for (const landmarks of multiFaceLandmarks) {
                drawConnectors(this.canvasContext, landmarks, FACEMESH_TESSELATION, { color: '#C0C0C070', lineWidth: 1 });
                drawConnectors(this.canvasContext, landmarks, FACEMESH_RIGHT_EYE, { color: '#FF3030' });
                drawConnectors(this.canvasContext, landmarks, FACEMESH_LEFT_EYE, { color: '#FF3030' });
                drawConnectors(this.canvasContext, landmarks, FACEMESH_LIPS, { color: '#E0E0E0' });
                drawConnectors(this.canvasContext, landmarks, FACEMESH_RIGHT_EYEBROW, { color: '#FFFF00' });
                drawConnectors(this.canvasContext, landmarks, FACEMESH_LEFT_EYEBROW, { color: '#FFFF00' });
            }
        }
    }
    
    drawFeedbackVisuals(options) {
        const { ear, mar, browRatio, thresholds } = options;
        const ctx = this.canvasContext;
        this.drawBar(ctx, 'Ojos', ear, thresholds.blink, 20, 50, 100, 0.4);
        this.drawBar(ctx, 'Boca', mar, thresholds.mouth, 20, 170, 100, 0.8);
        this.drawBar(ctx, 'Cejas', browRatio, thresholds.brow, 20, 290, 100, 0.4);
    }

    drawBar(ctx, label, value, threshold, x, y, height, maxValue) {
        const barWidth = 20;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(x, y, barWidth, height);
        const fillHeight = (value / maxValue) * height;
        ctx.fillStyle = value < threshold ? '#00FF00' : '#FF4444';
        ctx.fillRect(x, y + height - fillHeight, barWidth, fillHeight);
        const thresholdY = y + height - ((threshold / maxValue) * height);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - 5, thresholdY);
        ctx.lineTo(x + barWidth + 5, thresholdY);
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '14px Arial';
        ctx.fillText(label, x, y - 5);
        ctx.fillText(value.toFixed(2), x + barWidth + 10, y + height / 2);
    }

    async createFileFromUrl(path, url) {
        let request = new XMLHttpRequest();
        request.open('GET', url, true);
        request.responseType = 'arraybuffer';
        return new Promise(resolve => {
            request.onload = (ev) => {
                if (request.readyState === 4 && request.status === 200) {
                    let data = new Uint8Array(request.response);
                    cv.FS_createDataFile('/', path, data, true, false, false);
                    resolve();
                }
            };
            request.send();
        });
    }
}