#version 300 es
precision highp float;

// Attributes
in vec3 position;
in vec3 normal;
in vec2 uv;

// Uniforms
// projection 3D to 2D
uniform mat4 world;
uniform mat4 view;
uniform mat4 projection;
// material
uniform vec2 texture_scale;
uniform float mat_shininess;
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
    // Pass diffuse and specular illumination onto the fragment shader
    diffuse_illum = vec3(0.0, 0.0, 0.0);
    specular_illum = vec3(0.0, 0.0, 0.0);

    // calculate the vertex position in world space
    // formula: p = world * position
    vec4 world_position = world * vec4(position, 1.0);

    // transform the normal vector to world space
    // inverse transpose of the world matrix is used to correctly transform normals (handles non-uniform scaling)
    // formula: n = transpose(inverse(world)) * normal
    vec3 N = normalize(transpose(inverse(mat3(world))) * normal);

    // calculate direction from vertex to camera
    // formula: v = normalize(camera_position - p)
    vec3 V = normalize(camera_position - world_position.xyz);

    // add up every point light (max 8)
    for (int i = 0; i < 8; i++) {
        if (i >= num_lights) break;

        // calculate direction from vertex to light
        // formula: l = normalize(light_position - p)
        vec3 L = normalize(light_positions[i] - world_position.xyz);

        // calculate the reflected light direction
        // formula: r = 2 * dot(n, l) * n - l
        vec3 R = normalize(2.0 * dot(N, L) * N - L);

        // calculate diffuse illumination
        // formula: id = ip * max(dot(n, l), 0)
        float diffuse = max(dot(N, L), 0.0);
        diffuse_illum += light_colors[i] * diffuse;

        // only calculate specular illumination when
        // the surface is facing the light
        if (diffuse > 0.0) {

            // calculate specular illumination
            // formula: is = ip * max(dot(r, v), 0)^shininess
            float specular = pow(max(dot(R, V), 0.0),mat_shininess);

            specular_illum += light_colors[i] * specular;
        }
    }

    // Pass vertex texcoord onto the fragment shader
    model_uv = uv * texture_scale;

    // Transform and project vertex from 3D world-space to 2D screen-space
    gl_Position = projection * view * world * vec4(position, 1.0);
}
