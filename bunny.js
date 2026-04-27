console.log("bunny.js loaded");

const canvas = document.getElementById("myWebGLCanvas");
const gl = canvas.getContext("webgl");

if (!gl) {
    alert("WebGL is not supported.");
}

// --------------------
// Shaders
// --------------------
const vertexShaderSource = `
attribute vec3 aPosition;
attribute vec2 aTexCoord;

uniform mat4 uModelMatrix;
uniform mat4 uViewMatrix;
uniform mat4 uProjectionMatrix;

varying vec2 vTexCoord;

void main() {
  gl_Position = uProjectionMatrix * uViewMatrix * uModelMatrix * vec4(aPosition, 1.0);
  vTexCoord = aTexCoord;
}
`;

const fragmentShaderSource = `
precision mediump float;

varying vec2 vTexCoord;

uniform sampler2D uTexture;

void main() {
  gl_FragColor = texture2D(uTexture, vTexCoord);
}
`;

function createShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);

    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error(gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
    }

    return shader;
}

function createProgram(gl, vertexSource, fragmentSource) {
    const vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexSource);
    const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fragmentSource);

    const program = gl.createProgram();

    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error(gl.getProgramInfoLog(program));
        return null;
    }

    return program;
}

const program = createProgram(gl, vertexShaderSource, fragmentShaderSource);
gl.useProgram(program);

// --------------------
// Matrix helpers
// --------------------
function rotationYMatrix(angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);

    return new Float32Array([
        c, 0, -s, 0,
        0, 1, 0, 0,
        s, 0, c, 0,
        0, 0, 0, 1
    ]);
}

function translationMatrix(x, y, z) {
    return new Float32Array([
        1, 0, 0, 0,
        0, 1, 0, 0,
        0, 0, 1, 0,
        x, y, z, 1
    ]);
}

function perspectiveMatrix(fov, aspect, near, far) {
    const f = 1.0 / Math.tan(fov / 2);
    const rangeInv = 1.0 / (near - far);

    return new Float32Array([
        f / aspect, 0, 0, 0,
        0, f, 0, 0,
        0, 0, (near + far) * rangeInv, -1,
        0, 0, near * far * rangeInv * 2, 0
    ]);
}

// --------------------
// OBJ parser with generated texture coordinates
// --------------------
function parseOBJ(objText) {
    const positions = [];
    const finalData = [];

    const lines = objText.split("\n");

    for (let line of lines) {
        line = line.trim();

        if (line.startsWith("v ")) {
            const parts = line.split(/\s+/);

            const x = parseFloat(parts[1]);
            const y = parseFloat(parts[2]);
            const z = parseFloat(parts[3]);

            positions.push([x, y, z]);
        }

        if (line.startsWith("f ")) {
            const parts = line.split(/\s+/).slice(1);

            const faceIndices = parts.map(part => {
                return parseInt(part.split("/")[0]) - 1;
            });

            for (let i = 1; i < faceIndices.length - 1; i++) {
                addVertexWithGeneratedUV(positions[faceIndices[0]], finalData);
                addVertexWithGeneratedUV(positions[faceIndices[i]], finalData);
                addVertexWithGeneratedUV(positions[faceIndices[i + 1]], finalData);
            }
        }
    }

    return new Float32Array(finalData);
}

// The Stanford Bunny usually does not have UV coordinates.
// This creates simple spherical UVs from the x, y, z position.
function addVertexWithGeneratedUV(position, finalData) {
    const x = position[0];
    const y = position[1];
    const z = position[2];

    const length = Math.sqrt(x * x + y * y + z * z);

    let nx = x / length;
    let ny = y / length;
    let nz = z / length;

    const u = 0.5 + Math.atan2(nz, nx) / (2.0 * Math.PI);
    const v = 0.5 - Math.asin(ny) / Math.PI;

    // Position: x, y, z
    finalData.push(x, y, z);

    // Texture coordinate: u, v
    finalData.push(u, v);
}

// --------------------
// Keyboard controls
// --------------------
let rotateLeft = false;
let rotateRight = false;

document.addEventListener("keydown", function (event) {
    if (event.key === "ArrowLeft") {
        rotateLeft = true;
    }

    if (event.key === "ArrowRight") {
        rotateRight = true;
    }
});

document.addEventListener("keyup", function (event) {
    if (event.key === "ArrowLeft") {
        rotateLeft = false;
    }

    if (event.key === "ArrowRight") {
        rotateRight = false;
    }
});

// --------------------
// WebGL variables
// --------------------
const aPosition = gl.getAttribLocation(program, "aPosition");
const aTexCoord = gl.getAttribLocation(program, "aTexCoord");

const uModelMatrix = gl.getUniformLocation(program, "uModelMatrix");
const uViewMatrix = gl.getUniformLocation(program, "uViewMatrix");
const uProjectionMatrix = gl.getUniformLocation(program, "uProjectionMatrix");
const uTexture = gl.getUniformLocation(program, "uTexture");

const vertexBuffer = gl.createBuffer();

gl.enable(gl.DEPTH_TEST);

const viewMatrix = translationMatrix(0, -0.1, -0.5);

const projectionMatrix = perspectiveMatrix(
    Math.PI / 4,
    canvas.width / canvas.height,
    0.1,
    100
);

gl.uniformMatrix4fv(uViewMatrix, false, viewMatrix);
gl.uniformMatrix4fv(uProjectionMatrix, false, projectionMatrix);

let bunnyVertexCount = 0;
let angle = 0;
let textureLoaded = false;
let modelLoaded = false;

// --------------------
// Load texture.jpg
// --------------------
const texture = gl.createTexture();
const image = new Image();

image.onload = function () {
    gl.bindTexture(gl.TEXTURE_2D, texture);

    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

    gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        image
    );

    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);

    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(uTexture, 0);

    textureLoaded = true;
    startRenderingIfReady();
};

image.onerror = function () {
    console.error("Could not load texture.jpg");
};

image.src = "texture.jpg";

// --------------------
// Load bunny.obj
// --------------------
fetch("bunny.obj")
    .then(response => response.text())
    .then(objText => {
        const bunnyData = parseOBJ(objText);

        bunnyVertexCount = bunnyData.length / 5;

        gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, bunnyData, gl.STATIC_DRAW);

        const stride = 5 * 4;

        gl.vertexAttribPointer(
            aPosition,
            3,
            gl.FLOAT,
            false,
            stride,
            0
        );
        gl.enableVertexAttribArray(aPosition);

        gl.vertexAttribPointer(
            aTexCoord,
            2,
            gl.FLOAT,
            false,
            stride,
            3 * 4
        );
        gl.enableVertexAttribArray(aTexCoord);

        modelLoaded = true;
        startRenderingIfReady();
    })
    .catch(error => {
        console.error("Could not load bunny.obj:", error);
    });

function startRenderingIfReady() {
    if (modelLoaded && textureLoaded) {
        render();
    }
}

// --------------------
// Render loop
// --------------------
function render() {
    if (rotateLeft) {
        angle -= 0.03;
    }

    if (rotateRight) {
        angle += 0.03;
    }

    const modelMatrix = rotationYMatrix(angle);

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.05, 0.05, 0.08, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.uniformMatrix4fv(uModelMatrix, false, modelMatrix);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);

    gl.drawArrays(gl.TRIANGLES, 0, bunnyVertexCount);

    requestAnimationFrame(render);
}