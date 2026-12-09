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

// Output
out vec3 model_position;
out vec3 model_normal;
out vec2 model_uv;

void main() {
    // Transform vertex into world space (lights and camera are given in world space)
    vec4 world_pos = world * vec4(position, 1.0);

    // Normal matrix = inverse-transpose of the upper 3x3 of the world matrix.
    // Using `world` directly would skew normals when a model has non-uniform scaling.
    mat3 normal_matrix = transpose(inverse(mat3(world)));

    // Pass vertex position onto the fragment shader (world space)
    model_position = world_pos.xyz;
    // Pass vertex normal onto the fragment shader (world space, re-normalized per fragment)
    model_normal = normalize(normal_matrix * normal);
    // Pass vertex texcoord onto the fragment shader (scaled so textures can repeat)
    model_uv = uv * texture_scale;

    // Transform and project vertex from 3D world-space to 2D screen-space
    gl_Position = projection * view * world_pos;
}
