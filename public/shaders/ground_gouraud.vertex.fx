#version 300 es
precision highp float;

// Attributes
// no normal for ground, since it is flat
in vec3 position;
in vec2 uv;

// Uniforms
// projection 3D to 2D
uniform mat4 world;
uniform mat4 view;
uniform mat4 projection;
// height displacement
uniform vec2 ground_size;
uniform float height_scalar;
uniform sampler2D heightmap;
// material
uniform float mat_shininess;
uniform vec2 texture_scale;
// camera
uniform vec3 camera_position;
// lights
uniform int num_lights;
uniform vec3 light_positions[8];
uniform vec3 light_colors[8]; // Ip

// Output
out vec2 model_uv;
out vec3 diffuse_illum;
out vec3 specular_illum;

void main() {
    // Get initial position of vertex (prior to height displacement)
    vec4 world_pos = world * vec4(position, 1.0);

    // Pass diffuse and specular illumination onto the fragment shader
    diffuse_illum = vec3(0.0, 0.0, 0.0);
    specular_illum = vec3(0.0, 0.0, 0.0);

    // define the normal vector for a flat ground
    vec3 normal = vec3(0.0, 1.0, 0.0);

    // transform the normal vector to world space
    // formula: n = normalize(transpose(inverse(mat3(world))) * normal)
    vec3 N = normalize(transpose(inverse(mat3(world))) * normal);

    // calculate direction from vertex to camera
    // formula: v = normalize(camera_position - p)
    vec3 V = normalize(camera_position - world_pos.xyz);

    // only handle the first point light source
    if (num_lights > 0) {

        // calculate direction from vertex to light
        // formula: l = normalize(light_position - p)
        vec3 L = normalize(light_positions[0] - world_pos.xyz);

        // calculate the reflected light direction
        // formula: r = 2 * dot(n, l) * n - l
        vec3 R = normalize(2.0 * dot(N, L) * N - L);

        // calculate diffuse illumination
        // formula: id = ip * max(dot(n, l), 0)
        float diffuse = max(dot(N, L), 0.0);
        diffuse_illum = light_colors[0] * diffuse;

        // only calculate specular illumination when
        // the surface is facing the light
        if (diffuse > 0.0) {

            // calculate specular illumination
            // formula: is = ip * max(dot(r, v), 0)^shininess
            float specular = pow(max(dot(R, V), 0.0), mat_shininess);

            specular_illum = light_colors[0] * specular;
        }
    }

    // Pass vertex texcoord onto the fragment shader
    model_uv = uv;

    // Transform and project vertex from 3D world-space to 2D screen-space
    gl_Position = projection * view * world_pos;
}
