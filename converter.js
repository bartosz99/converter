// Plik: converter.js

/**
 * Stałe elipsoidy GRS80 (używanej w PL-1992)
 * WGS84 i GRS80 są praktycznie identyczne, więc nie jest wymagana transformacja datum.
 * a - półoś wielka
 * f - spłaszczenie
 */
const GRS80_A = 6378137.0; // [m]
const GRS80_F = 1 / 298.257222101;
const GRS80_E2 = 2 * GRS80_F - GRS80_F * GRS80_F; // e^2 = 2f - f^2

// Parametry układu PL-1992 (PUGW 1992)
const PL1992_L0 = 19.0; // Południk osiowy [stopnie]
const PL1992_M0 = 0.9993; // Współczynnik skali na południku osiowym
const PL1992_X0 = -5300000.0; // Przesunięcie X (dodatkowa stała)
const PL1992_Y0 = 500000.0; // Przesunięcie Y (dodatkowa stała)

/**
 * Konwertuje stopnie na radiany.
 * @param {number} degrees - Wartość w stopniach.
 * @returns {number} Wartość w radianach.
 */
function toRadians(degrees) {
    return degrees * (Math.PI / 180.0);
}

/**
 * Konwertuje radiany na stopnie.
 * @param {number} radians - Wartość w radianach.
 * @returns {number} Wartość w stopniach.
 */
function toDegrees(radians) {
    return radians * (180.0 / Math.PI);
}

/**
 * Oblicza odwrotne odwzorowanie Gaussa-Krügera (PUGW 1992 -> WGS84/GRS80).
 *
 * @param {number} X_1992 - Współrzędna X (pionowa) w układzie PUGW 1992.
 * @param {number} Y_1992 - Współrzędna Y (pozioma) w układzie PUGW 1992.
 * @returns {{lat: number, lon: number}} Obiekt z szerokością (lat) i długością (lon) geograficzną w WGS84 (stopnie).
 */
function puwg1992ToWGS84(X_1992, Y_1992) {
    // 1. Odwrotne przesunięcie i współczynnik skali
    const X = X_1992 - PL1992_X0;
    const Y = Y_1992 - PL1992_Y0;

    const x = X / PL1992_M0;
    const y = Y / PL1992_M0;

    // 2. Parametry elipsoidy GRS80
    const a = GRS80_A;
    const e2 = GRS80_E2;
    const n = (a - a * Math.sqrt(1 - e2)) / (a + a * Math.sqrt(1 - e2)); // (a-b)/(a+b)
    const n2 = n * n;
    const n3 = n2 * n;
    const n4 = n3 * n;
    const n5 = n4 * n;

    // 3. Obliczenie szerokości izometrycznej Q
    const Q = x / (a * (1 + n + 5 / 4 * n2 + 5 / 4 * n3 + 81 / 64 * n4 + 81 / 64 * n5));

    // 4. Obliczenie szerokości geograficznej B (iteracyjnie)
    let B = Q; // Pierwsze przybliżenie
    const maxIterations = 10;
    for (let i = 0; i < maxIterations; i++) {
        const B_prev = B;
        const sinB = Math.sin(B);
        const cosB = Math.cos(B);
        const W = Math.sqrt(1 - e2 * sinB * sinB);
        const N = a / W;
        const M = a * (1 - e2) / (W * W * W);

        const t = Math.tan(B);
        const eta2 = e2 * cosB * cosB / (1 - e2); // eta^2
        const v = N / M;

        // Obliczenie B z szeregu Taylora (odwrotne GK)
        const t2 = t * t;
        const t4 = t2 * t2;
        const t6 = t4 * t2;

        const B_part1 = Q;
        const B_part2 = -(v * t / 2) * (y / N) * (y / N);
        const B_part3 = (v * t / 24) * (y / N) ** 4 * (5 + 3 * t2 + eta2 - 9 * t2 * eta2 - 4 * eta2 * eta2);
        const B_part4 = -(v * t / 720) * (y / N) ** 6 * (61 + 90 * t2 + 45 * t4); // Uproszczony wzór, wystarczający dla większości zastosowań

        B = B_part1 + B_part2 + B_part3 + B_part4;

        if (Math.abs(B - B_prev) < 1e-12) {
            break;
        }
    }

    // 5. Obliczenie długości geograficznej L
    const sinB = Math.sin(B);
    const cosB = Math.cos(B);
    const W = Math.sqrt(1 - e2 * sinB * sinB);
    const N = a / W;
    const t = Math.tan(B);
    const eta2 = e2 * cosB * cosB / (1 - e2); // eta^2
    const v = N / M;

    const t2 = t * t;
    const t4 = t2 * t2;

    const L_part1 = (y / N) / cosB;
    const L_part2 = -(y / N) ** 3 / (6 * cosB) * (1 + 2 * t2 + eta2);
    const L_part3 = (y / N) ** 5 / (120 * cosB) * (5 + 28 * t2 + 24 * t4); // Uproszczony wzór

    const dL = L_part1 + L_part2 + L_part3; // dL w radianach

    const L_rad = toRadians(PL1992_L0) + dL;

    // 6. Wynik w stopniach
    const lat = toDegrees(B);
    const lon = toDegrees(L_rad);

    return { lat: lat, lon: lon };
}

/**
 * Funkcja obsługująca interfejs użytkownika.
 */
function convertCoordinates() {
    const inputArea = document.getElementById('inputCoordinates');
    const outputArea = document.getElementById('outputCoordinates');
    const inputLines = inputArea.value.trim().split('\n');
    let output = '';

    for (const line of inputLines) {
        const parts = line.trim().split(/[\s,;]+/); // Dzielenie po spacji, przecinku lub średniku
        if (parts.length >= 2) {
            const X_1992 = parseFloat(parts[0].replace(',', '.'));
            const Y_1992 = parseFloat(parts[1].replace(',', '.'));

            if (!isNaN(X_1992) && !isNaN(Y_1992)) {
                try {
                    const result = puwg1992ToWGS84(X_1992, Y_1992);
                    const lat = result.lat.toFixed(8).replace('.', ',');
                    const lon = result.lon.toFixed(8).replace('.', ',');
                    output += `PUGW 1992 (X: ${X_1992.toFixed(2)}, Y: ${Y_1992.toFixed(2)}) -> WGS84 (Lat: ${lat}, Lon: ${lon})\n`;
                } catch (e) {
                    output += `Błąd konwersji dla linii "${line}": ${e.message}\n`;
                }
            } else {
                output += `Nieprawidłowy format współrzędnych w linii: "${line}". Oczekiwano dwóch liczb.\n`;
            }
        } else if (line.trim() !== '') {
            output += `Nieprawidłowy format współrzędnych w linii: "${line}". Oczekiwano X i Y.\n`;
        }
    }

    outputArea.value = output;
}

// Dodanie nasłuchiwania zdarzeń po załadowaniu DOM
document.addEventListener('DOMContentLoaded', () => {
    const convertButton = document.getElementById('convertButton');
    if (convertButton) {
        convertButton.addEventListener('click', convertCoordinates);
    }
});
