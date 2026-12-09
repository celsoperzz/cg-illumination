import { Scene } from '@babylonjs/core/scene';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector2, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { KeyboardEventTypes } from '@babylonjs/core/Events/keyboardEvents';

const BASE_URL = import.meta.env.BASE_URL || '/';
const MAX_LIGHTS = 8;

// ---------- procedural textures ----------
// Every texture and heightmap is generated here in code, so the project needs no image files.
// Each generator returns {size, data} where data is RGB bytes (size * size * 3).

const TEX_SIZE = 256;

// small seeded random number generator so the textures look the same every time
function seededRandom(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// smooth "value noise" in [0, 1]: several layers of blurry random grids added together
function smoothNoise(size, octaves, seed, base) {
    const rand = seededRandom(seed);
    const out = new Float32Array(size * size);
    let amp = 1.0, total = 0.0;
    for (let o = 0; o < octaves; o++) {
        const cells = base * Math.pow(2, o);
        const grid = new Float32Array(cells * cells);
        for (let i = 0; i < grid.length; i++) grid[i] = rand();
        for (let y = 0; y < size; y++) {
            const gy = (y / size) * cells, y0 = Math.floor(gy), ty = gy - y0;
            const sy = ty * ty * (3 - 2 * ty);
            for (let x = 0; x < size; x++) {
                const gx = (x / size) * cells, x0 = Math.floor(gx), tx = gx - x0;
                const sx = tx * tx * (3 - 2 * tx);
                const x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells;
                const a = grid[y0 * cells + x0], b = grid[y0 * cells + x1];
                const c = grid[y1 * cells + x0], d = grid[y1 * cells + x1];
                const top = a + (b - a) * sx, bottom = c + (d - c) * sx;
                out[y * size + x] += amp * (top + (bottom - top) * sy);
            }
        }
        total += amp;
        amp *= 0.5;
    }
    for (let i = 0; i < out.length; i++) out[i] /= total;
    return out;
}

// fills an RGB image by calling pixel(u, v, index) -> [r, g, b] (0-255) for every pixel
function makeImage(size, pixel) {
    const data = new Uint8Array(size * size * 3);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const i = y * size + x;
            const c = pixel(x / size, y / size, i);
            data[i * 3]     = Math.max(0, Math.min(255, c[0]));
            data[i * 3 + 1] = Math.max(0, Math.min(255, c[1]));
            data[i * 3 + 2] = Math.max(0, Math.min(255, c[2]));
        }
    }
    return {size: size, data: data};
}

// heightmaps: 128 gray = flat; hills only toward the edges so objects sit on flat ground
function edgeFalloff(u, v) {
    const r = Math.sqrt((u - 0.5) ** 2 + (v - 0.5) ** 2);
    const t = Math.min(Math.max((r - 0.22) / 0.2, 0.0), 1.0);
    return t * t;
}
function grayImage(size, height) {
    return makeImage(size, (u, v, i) => {
        const g = height(u, v, i) * 255;
        return [g, g, g];
    });
}

const TEXTURE_GENERATORS = {
    'grass': () => {
        const n = smoothNoise(TEX_SIZE, 6, 11, 8);
        return makeImage(TEX_SIZE, (u, v, i) => {
            const g = 200 + 110 * (n[i] - 0.5);
            return [g, g, g];
        });
    },
    'sand': () => {
        const n = smoothNoise(TEX_SIZE, 6, 12, 8);
        const rand = seededRandom(3);
        return makeImage(TEX_SIZE, (u, v, i) => {
            const grain = rand() * 12;
            return [225 + 20 * n[i] + grain, 200 + 20 * n[i] + grain, 150 + 15 * n[i] + grain];
        });
    },
    'brick': () => {
        const n = smoothNoise(TEX_SIZE, 4, 1, 4);
        return makeImage(TEX_SIZE, (u, v, i) => {
            const row = Math.floor(v * 8);
            const bx = (u * 4 + 0.5 * (row % 2)) % 1.0;
            const by = (v * 8) % 1.0;
            if (bx < 0.04 || by < 0.08) return [200, 195, 185];   // mortar
            return [170 + 40 * n[i], 70 + 20 * n[i], 50 + 15 * n[i]];
        });
    },
    'wood': () => {
        const n = smoothNoise(TEX_SIZE, 4, 2, 4);
        return makeImage(TEX_SIZE, (u, v, i) => {
            const ring = Math.sin((u * 30 + n[i] * 6) * Math.PI) * 0.5 + 0.5;
            return [140 + 70 * ring, 90 + 45 * ring, 40 + 25 * ring];
        });
    },
    'shingles': () => makeImage(TEX_SIZE, (u, v) => {
        const row = Math.floor(v * 10);
        const sx = (u * 8 + 0.5 * (row % 2)) % 1.0;
        const sy = (v * 10) % 1.0;
        let g = 210 - 60 * sy;
        if (sx < 0.05) g = 120;
        if (sy > 0.92) g = 110;
        return [g, g, g];
    }),
    'beachball': () => {
        const colors = [[230, 50, 50], [255, 255, 255], [40, 110, 230], [255, 210, 40], [255, 255, 255], [60, 180, 80]];
        return makeImage(TEX_SIZE, (u, v) => {
            if (v < 0.12 || v > 0.88) return [255, 255, 255];   // white caps
            return colors[Math.floor(u * 6) % 6];
        });
    },
    'stripes': () => makeImage(TEX_SIZE, (u) => {
        return Math.floor(u * 8) % 2 === 0 ? [220, 60, 60] : [250, 250, 245];
    }),
    'yard': () => {
        const hills = smoothNoise(TEX_SIZE, 4, 21, 3);
        const detail = smoothNoise(TEX_SIZE, 5, 22, 4);
        return grayImage(TEX_SIZE, (u, v, i) =>
            0.5 + edgeFalloff(u, v) * (0.25 * hills[i] - 0.05) + 0.01 * (detail[i] - 0.5));
    },
    'park': () => {
        const hills = smoothNoise(TEX_SIZE, 4, 23, 3);
        return grayImage(TEX_SIZE, (u, v, i) =>
            0.5 + edgeFalloff(u, v) * (0.3 * hills[i] - 0.08));
    },
    'dunes': () => {
        const wave = smoothNoise(TEX_SIZE, 3, 24, 4);
        const detail = smoothNoise(TEX_SIZE, 5, 25, 4);
        return grayImage(TEX_SIZE, (u, v, i) =>
            0.5 + edgeFalloff(u, v) * 0.12 * Math.sin(u * 2 * Math.PI * 3 + 2 * wave[i]) + 0.015 * (detail[i] - 0.5));
    }
};

class Renderer {
    constructor(canvas, engine, material_callback, ground_mesh_callback) {
        this.canvas = canvas;
        this.engine = engine;
        this.scenes = [
            {
                // Scene 0: a house in a sunny yard
                scene: new Scene(this.engine),
                background_color: new Color4(0.55, 0.75, 0.95, 1.0),
                materials: null,
                ground_subdivisions: [100, 100],
                ground_mesh: null,
                camera: null,
                ambient: new Color3(0.25, 0.25, 0.28),
                lights: [],
                models: []
            },
            {
                // Scene 1: a park at night lit by street lamps
                scene: new Scene(this.engine),
                background_color: new Color4(0.03, 0.04, 0.10, 1.0),
                materials: null,
                ground_subdivisions: [100, 100],
                ground_mesh: null,
                camera: null,
                ambient: new Color3(0.08, 0.08, 0.10),
                lights: [],
                models: []
            },
            {
                // Scene 2: a beach at sunset
                scene: new Scene(this.engine),
                background_color: new Color4(0.93, 0.60, 0.48, 1.0),
                materials: null,
                ground_subdivisions: [100, 100],
                ground_mesh: null,
                camera: null,
                ambient: new Color3(0.22, 0.18, 0.18),
                lights: [],
                models: []
            }
        ];
        this.active_scene = 0;
        this.active_light = 0;
        this.shading_alg = 'gouraud';

        this.scenes.forEach((scene, idx) => {
            scene.materials = material_callback(scene.scene);
            scene.ground_mesh = ground_mesh_callback(scene.scene, scene.ground_subdivisions);
            this['createScene'+ idx](idx);

            // listen for keyboard input
            scene.scene.onKeyboardObservable.add((keyboard_info) => {

                // check if the current scene is active
                if (idx === Number(this.active_scene)) {

                    // check if a key was pressed
                    if (keyboard_info.type === KeyboardEventTypes.KEYDOWN) {

                        // call the keyboard light movement function
                        this.keyboardLightMovement(keyboard_info.event.key);
                    }
                }
            });
        });
    }

    // ---------- helpers shared by all scenes ----------

    setupEnvironment(current_scene, camera_position, camera_target) {
        let scene = current_scene.scene;
        scene.clearColor = current_scene.background_color;
        scene.ambientColor = current_scene.ambient;
        scene.useRightHandedSystem = true;

        current_scene.camera = new UniversalCamera('camera', camera_position, scene);
        current_scene.camera.setTarget(camera_target);
        current_scene.camera.upVector = new Vector3(0.0, 1.0, 0.0);
        current_scene.camera.attachControl(this.canvas, true);
        current_scene.camera.fov = 35.0 * (Math.PI / 180);
        current_scene.camera.minZ = 0.1;
        current_scene.camera.maxZ = 100.0;
    }

    // Adds a point light (capped at 8) plus a small glowing marker so you can see where it is
    addLight(current_scene, position, color) {
        if (current_scene.lights.length >= MAX_LIGHTS) {
            console.warn('Max of ' + MAX_LIGHTS + ' lights per scene');
            return null;
        }
        let scene = current_scene.scene;
        let idx = current_scene.lights.length;
        let light = new PointLight('light' + idx, position, scene);
        light.diffuse = color;
        light.specular = color;

        let marker_mat = new StandardMaterial('light_marker_mat' + idx, scene);
        marker_mat.disableLighting = true;
        marker_mat.emissiveColor = color;
        let marker = CreateSphere('light_marker' + idx, {diameter: 0.15, segments: 8}, scene);
        marker.material = marker_mat;
        marker.position = light.position.clone(); // synced every frame in updateShaderUniforms
        light.metadata = {marker: marker};

        current_scene.lights.push(light);
        return light;
    }

    // Builds the named texture in code (see TEXTURE_GENERATORS above), e.g. 'textures/brick.png' -> brick.
    // Heightmaps pass clamp = true so the ground edges don't wrap around.
    loadTexture(path, scene, clamp = false) {
        const name = path.split('/').pop().replace('.png', '');
        const image = TEXTURE_GENERATORS[name]();
        let tex = RawTexture.CreateRGBTexture(image.data, image.size, image.size, scene, true, false,
                                              Texture.TRILINEAR_SAMPLINGMODE);
        tex.wrapU = clamp ? Texture.CLAMP_ADDRESSMODE : Texture.WRAP_ADDRESSMODE;
        tex.wrapV = clamp ? Texture.CLAMP_ADDRESSMODE : Texture.WRAP_ADDRESSMODE;
        return tex;
    }

    setupGround(current_scene, scaling, metadata) {
        let ground_mesh = current_scene.ground_mesh;
        ground_mesh.scaling = scaling;
        ground_mesh.metadata = metadata;
        ground_mesh.material = current_scene.materials['ground_' + this.shading_alg];
    }

    addModel(current_scene, mesh, metadata) {
        mesh.metadata = metadata;
        mesh.material = current_scene.materials['illum_' + this.shading_alg];
        current_scene.models.push(mesh);
        return mesh;
    }

    // Small helper: a 1x1 white texture for "colored only" models
    whiteTexture(scene) {
        return RawTexture.CreateRGBTexture(new Uint8Array([255, 255, 255]), 1, 1, scene);
    }

    // A simple tree: wood trunk + squashed green sphere (non-uniform scaling)
    addTree(current_scene, x, z, wood, white) {
        let scene = current_scene.scene;
        let trunk = CreateCylinder('trunk', {diameter: 0.4, height: 2.0, tessellation: 24}, scene);
        trunk.position = new Vector3(x, 1.0, z);
        this.addModel(current_scene, trunk, {
            mat_color: new Color3(0.55, 0.40, 0.30),
            mat_texture: wood,
            mat_specular: new Color3(0.05, 0.05, 0.05),
            mat_shininess: 4,
            texture_scale: new Vector2(1.0, 2.0)
        });
        let leaves = CreateSphere('leaves', {segments: 24}, scene);
        leaves.position = new Vector3(x, 2.9, z);
        leaves.scaling = new Vector3(1.8, 2.2, 1.8);
        this.addModel(current_scene, leaves, {
            mat_color: new Color3(0.20, 0.55, 0.22),
            mat_texture: white,
            mat_specular: new Color3(0.1, 0.1, 0.1),
            mat_shininess: 8,
            texture_scale: new Vector2(1.0, 1.0)
        });
    }

    // ---------- scenes ----------

    // Scene 0: a house in a sunny yard
    createScene0(scene_idx) {
        let current_scene = this.scenes[scene_idx];
        let scene = current_scene.scene;
        let materials = current_scene.materials;

        this.setupEnvironment(current_scene, new Vector3(5.0, 3.0, 14.0), new Vector3(0.0, 1.6, 0.0));

        // Lights: warm sunlight + soft blue sky fill
        this.addLight(current_scene, new Vector3(6.0, 8.0, 7.0), new Color3(1.0, 0.95, 0.85));
        this.addLight(current_scene, new Vector3(-6.0, 4.0, 5.0), new Color3(0.30, 0.38, 0.55));

        let white = this.whiteTexture(scene);
        let brick = this.loadTexture('textures/brick.png', scene);
        let wood = this.loadTexture('textures/wood.png', scene);

        // Ground: grass (colored + textured), gentle hills only toward the edges
        this.setupGround(current_scene, new Vector3(30.0, 1.0, 30.0), {
            mat_color: new Color3(0.38, 0.72, 0.30),
            mat_texture: this.loadTexture('textures/grass.png', scene),
            mat_specular: new Color3(0.0, 0.0, 0.0),
            mat_shininess: 1,
            texture_scale: new Vector2(10.0, 10.0),
            height_scalar: 1.0,
            heightmap: this.loadTexture('heightmaps/yard.png', scene, true)
        });

        // Walls: brick (textured only), non-uniformly scaled cube
        let walls = CreateBox('walls', {size: 1}, scene);
        walls.position = new Vector3(0.0, 1.25, 0.0);
        walls.scaling = new Vector3(4.0, 2.5, 3.0);
        this.addModel(current_scene, walls, {
            mat_color: new Color3(1.0, 1.0, 1.0),
            mat_texture: brick,
            mat_specular: new Color3(0.05, 0.05, 0.05),
            mat_shininess: 4,
            texture_scale: new Vector2(1.5, 1.0)
        });

        // Roof: a long box turned 45 degrees so its top half forms the peak
        // (colored + textured: shingles tinted dark red)
        let roof = CreateBox('roof', {size: 1}, scene);
        roof.position = new Vector3(0.0, 2.5, 0.0);
        roof.scaling = new Vector3(3.98, 2.25, 2.25); // same width as the walls so the lower half stays hidden
        roof.rotation.x = Math.PI / 4;
        this.addModel(current_scene, roof, {
            mat_color: new Color3(0.70, 0.22, 0.18),
            mat_texture: this.loadTexture('textures/shingles.png', scene),
            mat_specular: new Color3(0.15, 0.15, 0.15),
            mat_shininess: 8,
            texture_scale: new Vector2(2.0, 1.0)
        });

        // Chimney: brick tinted darker (colored + textured)
        let chimney = CreateBox('chimney', {size: 1}, scene);
        chimney.position = new Vector3(1.3, 3.8, -0.5);
        chimney.scaling = new Vector3(0.5, 1.2, 0.5);
        this.addModel(current_scene, chimney, {
            mat_color: new Color3(0.8, 0.7, 0.7),
            mat_texture: brick,
            mat_specular: new Color3(0.05, 0.05, 0.05),
            mat_shininess: 4,
            texture_scale: new Vector2(0.5, 0.5)
        });

        // Door: wood (textured only)
        let door = CreateBox('door', {size: 1}, scene);
        door.position = new Vector3(0.0, 0.7, 1.52);
        door.scaling = new Vector3(0.8, 1.4, 0.08);
        this.addModel(current_scene, door, {
            mat_color: new Color3(1.0, 1.0, 1.0),
            mat_texture: wood,
            mat_specular: new Color3(0.2, 0.2, 0.2),
            mat_shininess: 16,
            texture_scale: new Vector2(1.0, 1.0)
        });

        // Windows: shiny light-blue glass (colored only)
        [-1.25, 1.25].forEach((x) => {
            let win = CreateBox('window', {size: 1}, scene);
            win.position = new Vector3(x, 1.5, 1.52);
            win.scaling = new Vector3(0.75, 0.7, 0.06);
            this.addModel(current_scene, win, {
                mat_color: new Color3(0.55, 0.75, 0.95),
                mat_texture: white,
                mat_specular: new Color3(1.0, 1.0, 1.0),
                mat_shininess: 64,
                texture_scale: new Vector2(1.0, 1.0)
            });
        });

        // A tree beside the house
        this.addTree(current_scene, -4.5, -0.5, wood, white);

        // A red ball on the lawn (colored only, shiny)
        let ball = CreateSphere('ball', {diameter: 0.7, segments: 32}, scene);
        ball.position = new Vector3(2.8, 0.35, 2.6);
        this.addModel(current_scene, ball, {
            mat_color: new Color3(0.85, 0.12, 0.10),
            mat_texture: white,
            mat_specular: new Color3(0.9, 0.9, 0.9),
            mat_shininess: 64,
            texture_scale: new Vector2(1.0, 1.0)
        });

        // Custom model (Person 1's diamond, built with VertexData): flattened into a kite in the sky
        let kite = this.createDiamond(scene);
        kite.position = new Vector3(-3.0, 5.2, 0.0);
        kite.scaling = new Vector3(0.9, 0.8, 0.15);
        kite.rotation.z = 0.35;
        this.addModel(current_scene, kite, {
            mat_color: new Color3(0.95, 0.80, 0.15),
            mat_texture: white,
            mat_specular: new Color3(0.6, 0.6, 0.6),
            mat_shininess: 32,
            texture_scale: new Vector2(1.0, 1.0)
        });
        console.log('diamond triangles:', kite.getTotalIndices() / 3);

        scene.onBeforeRenderObservable.add(() => {
            this.updateShaderUniforms(scene_idx, materials['illum_' + this.shading_alg]);
            this.updateShaderUniforms(scene_idx, materials['ground_' + this.shading_alg]);
        });
    }

    // Scene 1: a park at night lit by four street lamps and the moon (5 lights)
    createScene1(scene_idx) {
        let current_scene = this.scenes[scene_idx];
        let scene = current_scene.scene;
        let materials = current_scene.materials;

        this.setupEnvironment(current_scene, new Vector3(0.0, 3.0, 13.0), new Vector3(0.0, 1.0, 0.0));

        let white = this.whiteTexture(scene);
        let wood = this.loadTexture('textures/wood.png', scene);

        // Moon: dim cool blue from high above
        this.addLight(current_scene, new Vector3(-8.0, 10.0, -8.0), new Color3(0.25, 0.30, 0.50));

        // Street lamps: dark pole + shade, with a light just under the shade
        const lamps = [
            {x: -4.0, z:  0.5, color: new Color3(1.0, 0.75, 0.40)},  // warm yellow
            {x:  4.0, z:  0.5, color: new Color3(1.0, 0.75, 0.40)},  // warm yellow
            {x: -4.0, z: -6.0, color: new Color3(0.70, 0.80, 1.0)},  // cool white
            {x:  4.0, z: -6.0, color: new Color3(0.70, 0.80, 1.0)}   // cool white
        ];
        lamps.forEach((lamp) => {
            let pole = CreateCylinder('pole', {diameter: 0.12, height: 3.0, tessellation: 16}, scene);
            pole.position = new Vector3(lamp.x, 1.5, lamp.z);
            this.addModel(current_scene, pole, {
                mat_color: new Color3(0.20, 0.20, 0.22),
                mat_texture: white,
                mat_specular: new Color3(0.6, 0.6, 0.6),
                mat_shininess: 32,
                texture_scale: new Vector2(1.0, 1.0)
            });
            let shade = CreateCylinder('shade', {diameterTop: 0.15, diameterBottom: 0.6, height: 0.3, tessellation: 24}, scene);
            shade.position = new Vector3(lamp.x, 3.15, lamp.z);
            this.addModel(current_scene, shade, {
                mat_color: new Color3(0.15, 0.30, 0.20),
                mat_texture: white,
                mat_specular: new Color3(0.5, 0.5, 0.5),
                mat_shininess: 32,
                texture_scale: new Vector2(1.0, 1.0)
            });
            this.addLight(current_scene, new Vector3(lamp.x, 2.9, lamp.z), lamp.color);
        });

        // Ground: darker grass
        this.setupGround(current_scene, new Vector3(30.0, 1.0, 30.0), {
            mat_color: new Color3(0.30, 0.60, 0.28),
            mat_texture: this.loadTexture('textures/grass.png', scene),
            mat_specular: new Color3(0.0, 0.0, 0.0),
            mat_shininess: 1,
            texture_scale: new Vector2(10.0, 10.0),
            height_scalar: 1.0,
            heightmap: this.loadTexture('heightmaps/park.png', scene, true)
        });

        // Bench: wood seat + backrest (non-uniform boxes), dark metal legs
        let seat = CreateBox('seat', {size: 1}, scene);
        seat.position = new Vector3(0.0, 0.55, 1.0);
        seat.scaling = new Vector3(2.4, 0.1, 0.6);
        this.addModel(current_scene, seat, {
            mat_color: new Color3(1.0, 1.0, 1.0),           // textured only
            mat_texture: wood,
            mat_specular: new Color3(0.2, 0.2, 0.2),
            mat_shininess: 16,
            texture_scale: new Vector2(1.0, 1.0)
        });
        let back = CreateBox('backrest', {size: 1}, scene);
        back.position = new Vector3(0.0, 0.95, 0.72);
        back.scaling = new Vector3(2.4, 0.5, 0.08);
        this.addModel(current_scene, back, {
            mat_color: new Color3(0.65, 0.45, 0.35),        // colored + textured (darker stain)
            mat_texture: wood,
            mat_specular: new Color3(0.2, 0.2, 0.2),
            mat_shininess: 16,
            texture_scale: new Vector2(1.0, 1.0)
        });
        [[-1.05, 0.8], [1.05, 0.8], [-1.05, 1.2], [1.05, 1.2]].forEach(([x, z]) => {
            let leg = CreateBox('leg', {size: 1}, scene);
            leg.position = new Vector3(x, 0.25, z);
            leg.scaling = new Vector3(0.08, 0.5, 0.08);
            this.addModel(current_scene, leg, {
                mat_color: new Color3(0.15, 0.15, 0.15),
                mat_texture: white,
                mat_specular: new Color3(0.5, 0.5, 0.5),
                mat_shininess: 32,
                texture_scale: new Vector2(1.0, 1.0)
            });
        });

        // Basketball left by the bench (colored only)
        let ball = CreateSphere('basketball', {diameter: 0.6, segments: 32}, scene);
        ball.position = new Vector3(1.9, 0.3, 2.4);
        this.addModel(current_scene, ball, {
            mat_color: new Color3(0.90, 0.45, 0.12),
            mat_texture: white,
            mat_specular: new Color3(0.4, 0.4, 0.4),
            mat_shininess: 24,
            texture_scale: new Vector2(1.0, 1.0)
        });

        // Green trash can (colored only)
        let can = CreateCylinder('trash_can', {diameter: 0.6, height: 0.9, tessellation: 24}, scene);
        can.position = new Vector3(-2.2, 0.45, 1.4);
        this.addModel(current_scene, can, {
            mat_color: new Color3(0.12, 0.40, 0.22),
            mat_texture: white,
            mat_specular: new Color3(0.5, 0.5, 0.5),
            mat_shininess: 32,
            texture_scale: new Vector2(1.0, 1.0)
        });

        // Custom model (Person 1's diamond): a crystal sculpture on a stone pedestal
        let pedestal = CreateBox('pedestal', {size: 1}, scene);
        pedestal.position = new Vector3(0.0, 0.5, -3.5);
        pedestal.scaling = new Vector3(0.8, 1.0, 0.8);
        this.addModel(current_scene, pedestal, {
            mat_color: new Color3(0.55, 0.55, 0.58),
            mat_texture: white,
            mat_specular: new Color3(0.2, 0.2, 0.2),
            mat_shininess: 8,
            texture_scale: new Vector2(1.0, 1.0)
        });
        let crystal = this.createDiamond(scene);
        crystal.position = new Vector3(0.0, 1.75, -3.5);
        crystal.scaling = new Vector3(0.6, 0.7, 0.6);
        this.addModel(current_scene, crystal, {
            mat_color: new Color3(0.15, 0.75, 0.85),
            mat_texture: white,
            mat_specular: new Color3(0.9, 0.9, 0.9),
            mat_shininess: 32,
            texture_scale: new Vector2(1.0, 1.0)
        });

        // Trees in the background
        this.addTree(current_scene, -7.0, -3.0, wood, white);
        this.addTree(current_scene, 7.0, -3.5, wood, white);
        this.addTree(current_scene, 0.0, -9.0, wood, white);

        scene.onBeforeRenderObservable.add(() => {
            // slowly turn the crystal so its flat faces catch the lamp light
            crystal.rotation.y += 0.4 * scene.getEngine().getDeltaTime() / 1000.0;

            this.updateShaderUniforms(scene_idx, materials['illum_' + this.shading_alg]);
            this.updateShaderUniforms(scene_idx, materials['ground_' + this.shading_alg]);
        });
    }

    // Scene 2: a beach at sunset (orange sun, pink sky, blue fill)
    createScene2(scene_idx) {
        let current_scene = this.scenes[scene_idx];
        let scene = current_scene.scene;
        let materials = current_scene.materials;

        this.setupEnvironment(current_scene, new Vector3(0.0, 3.0, 12.0), new Vector3(0.0, 0.8, 0.0));

        this.addLight(current_scene, new Vector3(-8.0, 2.5, -6.0), new Color3(1.0, 0.55, 0.25));  // low orange sun
        this.addLight(current_scene, new Vector3(6.0, 6.0, 4.0), new Color3(0.60, 0.35, 0.50));   // pink sky
        this.addLight(current_scene, new Vector3(0.0, 8.0, 10.0), new Color3(0.25, 0.30, 0.45));  // blue fill

        let white = this.whiteTexture(scene);
        let sand = this.loadTexture('textures/sand.png', scene);
        let stripes = this.loadTexture('textures/stripes.png', scene);

        // Ground: sand with low dunes toward the edges
        this.setupGround(current_scene, new Vector3(24.0, 1.0, 24.0), {
            mat_color: new Color3(1.0, 1.0, 1.0),
            mat_texture: sand,
            mat_specular: new Color3(0.05, 0.05, 0.05),
            mat_shininess: 4,
            texture_scale: new Vector2(6.0, 6.0),
            height_scalar: 1.0,
            heightmap: this.loadTexture('heightmaps/dunes.png', scene, true)
        });

        // Umbrella: white pole + red/white striped cone (textured only)
        let pole = CreateCylinder('umbrella_pole', {diameter: 0.08, height: 2.4, tessellation: 12}, scene);
        pole.position = new Vector3(-2.0, 1.2, -0.5);
        this.addModel(current_scene, pole, {
            mat_color: new Color3(0.95, 0.95, 0.95),
            mat_texture: white,
            mat_specular: new Color3(0.5, 0.5, 0.5),
            mat_shininess: 32,
            texture_scale: new Vector2(1.0, 1.0)
        });
        let canopy = CreateCylinder('umbrella_canopy', {diameterTop: 0.0, diameterBottom: 3.0, height: 0.7, tessellation: 32}, scene);
        canopy.position = new Vector3(-2.0, 2.55, -0.5);
        this.addModel(current_scene, canopy, {
            mat_color: new Color3(1.0, 1.0, 1.0),
            mat_texture: stripes,
            mat_specular: new Color3(0.2, 0.2, 0.2),
            mat_shininess: 8,
            texture_scale: new Vector2(1.0, 1.0)
        });

        // Towel: flat stretched box, stripes tinted blue (colored + textured)
        let towel = CreateBox('towel', {size: 1}, scene);
        towel.position = new Vector3(-1.4, 0.02, 1.0);
        towel.scaling = new Vector3(1.0, 0.03, 2.0);
        towel.rotation.y = 0.25;
        this.addModel(current_scene, towel, {
            mat_color: new Color3(0.45, 0.65, 1.0),
            mat_texture: stripes,
            mat_specular: new Color3(0.0, 0.0, 0.0),
            mat_shininess: 1,
            texture_scale: new Vector2(1.0, 1.0)
        });

        // Beach ball (textured only), slowly rolling in place
        let ball = CreateSphere('beach_ball', {diameter: 0.8, segments: 32}, scene);
        ball.position = new Vector3(0.9, 0.4, 2.0);
        this.addModel(current_scene, ball, {
            mat_color: new Color3(1.0, 1.0, 1.0),
            mat_texture: this.loadTexture('textures/beachball.png', scene),
            mat_specular: new Color3(0.9, 0.9, 0.9),
            mat_shininess: 48,
            texture_scale: new Vector2(1.0, 1.0)
        });

        // Sandcastle: base + 4 towers + pointed tops (colored + textured sand)
        const castle_mat = () => ({
            mat_color: new Color3(0.95, 0.85, 0.65),
            mat_texture: sand,
            mat_specular: new Color3(0.05, 0.05, 0.05),
            mat_shininess: 4,
            texture_scale: new Vector2(1.0, 1.0)
        });
        let base = CreateBox('castle_base', {size: 1}, scene);
        base.position = new Vector3(2.8, 0.3, -0.5);
        base.scaling = new Vector3(1.6, 0.6, 1.6);
        this.addModel(current_scene, base, castle_mat());
        [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]].forEach(([dx, dz]) => {
            let tower = CreateCylinder('castle_tower', {diameter: 0.4, height: 1.0, tessellation: 20}, scene);
            tower.position = new Vector3(2.8 + dx, 0.5, -0.5 + dz);
            this.addModel(current_scene, tower, castle_mat());
            let top = CreateCylinder('castle_top', {diameterTop: 0.0, diameterBottom: 0.5, height: 0.4, tessellation: 20}, scene);
            top.position = new Vector3(2.8 + dx, 1.2, -0.5 + dz);
            this.addModel(current_scene, top, castle_mat());
        });

        // Custom model (Person 1's diamond): a kite flying over the beach (colored + textured)
        let kite = this.createDiamond(scene);
        kite.position = new Vector3(1.0, 3.9, -2.0);
        kite.scaling = new Vector3(0.9, 0.8, 0.15);
        kite.rotation.z = -0.3;
        this.addModel(current_scene, kite, {
            mat_color: new Color3(0.75, 0.45, 1.0),
            mat_texture: stripes,
            mat_specular: new Color3(0.5, 0.5, 0.5),
            mat_shininess: 16,
            texture_scale: new Vector2(1.0, 1.0)
        });

        // Bucket: blue tapered cylinder (colored only)
        let bucket = CreateCylinder('bucket', {diameterTop: 0.5, diameterBottom: 0.38, height: 0.45, tessellation: 24}, scene);
        bucket.position = new Vector3(4.2, 0.225, 1.0);
        this.addModel(current_scene, bucket, {
            mat_color: new Color3(0.20, 0.50, 0.90),
            mat_texture: white,
            mat_specular: new Color3(0.7, 0.7, 0.7),
            mat_shininess: 32,
            texture_scale: new Vector2(1.0, 1.0)
        });

        scene.onBeforeRenderObservable.add(() => {
            let dt = scene.getEngine().getDeltaTime() / 1000.0;
            ball.rotation.y += 0.6 * dt;
            kite.rotation.z = -0.3 + 0.08 * Math.sin(performance.now() / 600.0); // kite sways in the wind

            this.updateShaderUniforms(scene_idx, materials['illum_' + this.shading_alg]);
            this.updateShaderUniforms(scene_idx, materials['ground_' + this.shading_alg]);
        });
    }

    // ---------- custom model (Person 1) ----------

    createDiamond(scene){
        let positions = [];
        let indices = [];
        let uvs = [];
        let normals = [];

        // dimensions of the diamond
        const sides = 12;
        const height = 1;
        const radius = 0.65;

        // define the top and bottom vertices
        let top = new Vector3(0.0, height, 0.0);
        let bottom = new Vector3(0.0, -height, 0.0);

        // vertices in the middles of the diamond
        let middle_vertices = [];

        for (let i = 0; i < sides; i++) {

            // calculate the angle of each vertex
            // formula: angle = 2 * pi * i / sides
            let angle = 2.0 * Math.PI * i / sides;

            // calculate the vertex coordinates
            // formula: x = radius * cos(angle)
            // formula: z = radius * sin(angle)
            let x = radius * Math.cos(angle);
            let z = radius * Math.sin(angle);

            middle_vertices.push(new Vector3(x, 0.0, z));
        }

        // helper function to create a triangle
        function addTriangle(v0, v1, v2) {

            // calculate the index of the first vertex
            let index = positions.length / 3;

            // store the three vertex positions
            positions.push(
                v0.x, v0.y, v0.z,
                v1.x, v1.y, v1.z,
                v2.x, v2.y, v2.z
            );

            // define the triangle indices using babylon's winding convention
            indices.push(index, index + 2, index + 1);

            // calculate the two edge vectors
            // formula: v01 = v1 - v0
            // formula: v02 = v2 - v0
            let v01 = v1.subtract(v0);
            let v02 = v2.subtract(v0);

            // calculate and normalize the plane normal
            // formula: n = normalize(v01 x v02)
            let normal = Vector3.Cross(v01, v02).normalize();

            // assign the same normal to all three vertices
            for (let i = 0; i < 3; i++) {
                normals.push(normal.x, normal.y, normal.z);
            }

            // assign texture coordinates to the triangle
            uvs.push(
                0.5, 1.0,
                0.0, 0.0,
                1.0, 0.0
            );
        }

        // create the upper and lower triangles
        // total triangles = 12 * 2 = 24
        for (let i = 0; i < sides; i++) {

            // get the next vertex around the ring
            let next = (i + 1) % sides;

            // create the upper triangle
            addTriangle(top, middle_vertices[next], middle_vertices[i]);

            // create the lower triangle
            addTriangle(bottom, middle_vertices[i], middle_vertices[next]);
        }

        // create the custom mesh
        let diamond = new Mesh('diamond', scene);

        // create and assign the vertex data
        let vertex_data = new VertexData();

        vertex_data.positions = positions;
        vertex_data.indices = indices;
        vertex_data.uvs = uvs;
        vertex_data.normals = normals;

        // apply the vertex data to the mesh
        vertex_data.applyToMesh(diamond);

        return diamond;
    }

    // sends camera and light info to the shaders
    updateShaderUniforms(scene_idx, shader) {
        let current_scene = this.scenes[scene_idx];
        let lights = current_scene.lights.slice(0, MAX_LIGHTS);
        shader.setVector3('camera_position', current_scene.camera.position);
        shader.setColor3('ambient', current_scene.scene.ambientColor);
        shader.setInt('num_lights', lights.length);
        let light_positions = [];
        let light_colors = [];
        lights.forEach((light) => {
            light_positions.push(light.position.x, light.position.y, light.position.z);
            light_colors.push(light.diffuse);
            if (light.metadata && light.metadata.marker) {
                light.metadata.marker.position.copyFrom(light.position);
            }
        });
        shader.setArray3('light_positions', light_positions);
        shader.setColor3Array('light_colors', light_colors);
    }

    getActiveScene() {
        return this.scenes[this.active_scene].scene;
    }

    setActiveScene(idx) {
        this.active_scene = idx;
        // the newly active scene may have fewer lights than the old one
        if (this.active_light >= this.scenes[idx].lights.length) {
            this.active_light = 0;
        }
    }

    setShadingAlgorithm(algorithm) {
        this.shading_alg = algorithm;

        this.scenes.forEach((scene) => {
            let materials = scene.materials;
            let ground_mesh = scene.ground_mesh;

            ground_mesh.material = materials['ground_' + this.shading_alg];
            scene.models.forEach((model) => {
                model.material = materials['illum_' + this.shading_alg];
            });
        });
    }

    setHeightScale(scale) {
        this.scenes.forEach((scene) => {
            let ground_mesh = scene.ground_mesh;
            ground_mesh.metadata.height_scalar = scale;
        });
    }

    setActiveLight(idx) {
        console.log(idx);
        this.active_light = idx;
    }

    keyboardLightMovement(key) {

        // get the current scene
        let current_scene = this.scenes[this.active_scene];

        // get the selected light
        let light = current_scene.lights[this.active_light];

        // check if the selected light exists
        if (!light) {
            return;
        }

        // distance the light moves per keypress
        let step = 1.0;

        // move the selected light based on keyboard input
        switch (key.toLowerCase()) {

            // translate negative x
            case 'a':
                light.position.x -= step;
                break;

            // translate positive x
            case 'd':
                light.position.x += step;
                break;

            // translate negative y
            case 'f':
                light.position.y -= step;
                break;

            // translate positive y
            case 'r':
                light.position.y += step;
                break;

            // translate negative z
            case 'w':
                light.position.z -= step;
                break;

            // translate positive z
            case 's':
                light.position.z += step;
                break;
        }
    }
}

export { Renderer }
