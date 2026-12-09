#version 300 es
precision highp float;

// Attributes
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
uniform vec2 texture_scale;

// Output
out vec3 model_position;
out vec3 model_normal;
out vec2 model_uv;

// Height displacement: d = 2.0 * scale * (gray - 0.5)
//   black -> down `scale` units, 50% gray -> unchanged, white -> up `scale` units
float displacement(vec2 tex_uv) {
    float gray = texture(heightmap, tex_uv).r;
    return 2.0 * height_scalar * (gray - 0.5);
}

// World-space position of a ground point given its texture coordinate.
// The ground mesh is built on [-0.5, 0.5] in x/z with (u, v) = (x + 0.5, z + 0.5),
// so a neighbor's model-space x/z can be rebuilt directly from its uv.
vec3 displacedWorldPosition(vec2 tex_uv) {
    vec3 model_pos = vec3(tex_uv.x - 0.5, displacement(tex_uv), tex_uv.y - 0.5);
    return (world * vec4(model_pos, 1.0)).xyz;
}

void main() {
    // Offset of one heightmap texel, used to find two "nearby" points
    vec2 texel = 1.0 / vec2(textureSize(heightmap, 0));

    // Displaced position of this vertex
    vec3 world_pos = displacedWorldPosition(uv);

    // Neighbor 1: slightly to the right (+u -> +x)
    vec3 neighbor1_pos = displacedWorldPosition(uv + vec2(texel.x, 0.0));
    // Neighbor 2: slightly "above" (-v -> -z, i.e. further away / up the screen
    // from the default camera, which sits at +z looking toward -z)
    vec3 neighbor2_pos = displacedWorldPosition(uv - vec2(0.0, texel.y));

    // tangent x bitangent = (+x) x (-z) = +y, so the normal points up out of the ground
    vec3 tangent = neighbor1_pos - world_pos;
    vec3 bitangent = neighbor2_pos - world_pos;

    // Pass vertex position onto the fragment shader
    model_position = world_pos;
    // Pass vertex normal onto the fragment shader
    model_normal = normalize(cross(tangent, bitangent));
    // Pass vertex texcoord onto the fragment shader
    model_uv = uv * texture_scale;

    // Transform and project vertex from 3D world-space to 2D screen-space
    gl_Position = projection * view * vec4(world_pos, 1.0);
}
