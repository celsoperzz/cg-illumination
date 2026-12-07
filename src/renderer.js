import { Scene } from '@babylonjs/core/scene';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector2, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { KeyboardEventTypes } from '@babylonjs/core/Events/keyboardEvents';

const BASE_URL = import.meta.env.BASE_URL || '/';

class Renderer {
    constructor(canvas, engine, material_callback, ground_mesh_callback) {
        this.canvas = canvas;
        this.engine = engine;
        this.scenes = [
            {
                scene: new Scene(this.engine),
                background_color: new Color4(0.1, 0.1, 0.1, 1.0),
                materials: null,
                ground_subdivisions: [50, 50],
                ground_mesh: null,
                camera: null,
                ambient: new Color3(0.2, 0.2, 0.2),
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

    // creates the camera, lights, ground, sphere, and box for scene 0
    createScene0(scene_idx) {
        let current_scene = this.scenes[scene_idx];
        let scene = current_scene.scene;
        let materials = current_scene.materials;
        let ground_mesh = current_scene.ground_mesh;

        // Set scene-wide / environment values
        scene.clearColor = current_scene.background_color;
        scene.ambientColor = current_scene.ambient;
        scene.useRightHandedSystem = true;

        // Create camera
        current_scene.camera = new UniversalCamera('camera', new Vector3(0.0, 1.8, 10.0), scene);
        current_scene.camera.setTarget(new Vector3(0.0, 1.8, 0.0));
        current_scene.camera.upVector = new Vector3(0.0, 1.0, 0.0);
        current_scene.camera.attachControl(this.canvas, true);
        current_scene.camera.fov = 35.0 * (Math.PI / 180);
        current_scene.camera.minZ = 0.1;
        current_scene.camera.maxZ = 100.0;

        // Create point light sources
        let light0 = new PointLight('light0', new Vector3(1.0, 1.0, 5.0), scene);
        light0.diffuse = new Color3(1.0, 1.0, 1.0);
        light0.specular = new Color3(1.0, 1.0, 1.0);
        current_scene.lights.push(light0);

        let light1 = new PointLight('light1', new Vector3(0.0, 3.0, 0.0), scene);
        light1.diffuse = new Color3(1.0, 1.0, 1.0);
        light1.specular = new Color3(1.0, 1.0, 1.0);
        current_scene.lights.push(light1);

        // Create ground mesh
        let white_texture = RawTexture.CreateRGBTexture(new Uint8Array([255, 255, 255]), 1, 1, scene);
        let ground_heightmap = new Texture(BASE_URL + 'heightmaps/default.png', scene);
        ground_mesh.scaling = new Vector3(20.0, 1.0, 20.0);
        ground_mesh.metadata = {
            mat_color: new Color3(0.10, 0.65, 0.15),
            mat_texture: white_texture,
            mat_specular: new Color3(0.0, 0.0, 0.0),
            mat_shininess: 1,
            texture_scale: new Vector2(1.0, 1.0),
            height_scalar: 1.0,
            heightmap: ground_heightmap
        }
        ground_mesh.material = materials['ground_' + this.shading_alg];
        
        // Create other models
        let sphere = CreateSphere('sphere', {segments: 32}, scene);
        sphere.position = new Vector3(1.0, 0.5, 3.0);
        sphere.metadata = {
            mat_color: new Color3(0.10, 0.35, 0.88),
            mat_texture: white_texture,
            mat_specular: new Color3(0.8, 0.8, 0.8),
            mat_shininess: 16,
            texture_scale: new Vector2(1.0, 1.0)
        }
        sphere.material = materials['illum_' + this.shading_alg];
        current_scene.models.push(sphere);

        let box = CreateBox('box', {width: 2, height: 1, depth: 1}, scene);
        box.position = new Vector3(-1.0, 0.5, 2.0);
        box.metadata = {
            mat_color: new Color3(0.75, 0.15, 0.05),
            mat_texture: white_texture,
            mat_specular: new Color3(0.4, 0.4, 0.4),
            mat_shininess: 4,
            texture_scale: new Vector2(1.0, 1.0)
        }
        box.material = materials['illum_' + this.shading_alg];
        current_scene.models.push(box);

        // Create the custom diamond shape
        let diamond = this.createDiamond(scene);
        diamond.position = new Vector3(0.0, 1.0, 0.0);

        diamond.metadata = {
            mat_color: new Color3(0.15, 0.75, 0.85),
            mat_texture: white_texture,
            mat_specular: new Color3(0.9, 0.9, 0.9),
            mat_shininess: 32,
            texture_scale: new Vector2(1.0, 1.0)
        };

        diamond.material = materials['illum_' + this.shading_alg];
        current_scene.models.push(diamond);

        // verify the number of triangles
        console.log('diamond triangles:', diamond.getTotalIndices() / 3);


        // Animation function - called before each frame gets rendered
        scene.onBeforeRenderObservable.add(() => {
            // update models and lights here (if needed)
            // ...

            // testing update to push

            // update uniforms in shader programs
            this.updateShaderUniforms(scene_idx, materials['illum_' + this.shading_alg]);
            this.updateShaderUniforms(scene_idx, materials['ground_' + this.shading_alg]);
        });
    }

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
        shader.setVector3('camera_position', current_scene.camera.position);
        shader.setColor3('ambient', current_scene.scene.ambientColor);
        shader.setInt('num_lights', current_scene.lights.length);
        let light_positions = [];
        let light_colors = [];
        current_scene.lights.forEach((light) => {
            light_positions.push(light.position.x, light.position.y, light.position.z);
            light_colors.push(light.diffuse);
        });
        shader.setArray3('light_positions', light_positions);
        shader.setColor3Array('light_colors', light_colors);
    }

    // returns the current scene 
    getActiveScene() {
        return this.scenes[this.active_scene].scene;
    }
    
    // Switches between scenes (if multiple scenes are created)
    setActiveScene(idx) {
        this.active_scene = idx;
    }

    // Switches between Gouraud and Phong shading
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

    // Controls how much the ground's vertices move up or down based on a heightmap
    setHeightScale(scale) {
        this.scenes.forEach((scene) => {
            let ground_mesh = scene.ground_mesh;
            ground_mesh.metadata.height_scalar = scale;
        });
    }

    // determines which light is selected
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
        const step = 0.1;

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
