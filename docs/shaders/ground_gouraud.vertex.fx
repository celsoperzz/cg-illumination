#version 300 es
precision highp float;

// Attributes
// no normal attribute for ground: it is computed from the heightmap below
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

// height displacement (same as ground_phong.vertex.fx)
// formula: d = 2.0 * scale * (gray - 0.5)
float displacement(vec2 tex_uv) {
    float gray = texture(heightmap, tex_uv).r;
    return 2.0 * height_scalar * (gray - 0.5);
}

// world-space position of a ground point from its texture coordinate
// (ground mesh spans [-0.5, 0.5] in x/z with u = x + 0.5, v = z + 0.5)
vec3 displacedWorldPosition(vec2 tex_uv) {
    vec3 model_pos = vec3(tex_uv.x - 0.5, displacement(tex_uv), tex_uv.y - 0.5);
    return (world * vec4(model_pos, 1.0)).xyz;
}

void main() {
    // offset of one heightmap texel, used to find two nearby points
    vec2 texel = 1.0 / vec2(textureSize(heightmap, 0));

    // displaced vertex position and two nearby neighbors
    vec3 world_pos = displacedWorldPosition(uv);
    vec3 neighbor1_pos = displacedWorldPosition(uv + vec2(texel.x, 0.0)); // slightly right
    vec3 neighbor2_pos = displacedWorldPosition(uv - vec2(0.0, texel.y)); // slightly above

    // normal from the displaced surface
    // formula: n = normalize(tangent x bitangent)
    vec3 tangent = neighbor1_pos - world_pos;
    vec3 bitangent = neighbor2_pos - world_pos;
    vec3 N = normalize(cross(tangent, bitangent));

    // Pass diffuse and specular illumination onto the fragment shader
    diffuse_illum = vec3(0.0, 0.0, 0.0);
    specular_illum = vec3(0.0, 0.0, 0.0);

    // calculate direction from vertex to camera
    // formula: v = normalize(camera_position - p)
    vec3 V = normalize(camera_position - world_pos);

    // add up every point light (max 8)
    for (int i = 0; i < 8; i++) {
        if (i >= num_lights) break;

        // calculate direction from vertex to light
        // formula: l = normalize(light_position - p)
        vec3 L = normalize(light_positions[i] - world_pos);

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
            float specular = pow(max(dot(R, V), 0.0), mat_shininess);

            specular_illum += light_colors[i] * specular;
        }
    }

    // Pass vertex texcoord onto the fragment shader (scaled so textures can repeat)
    model_uv = uv * texture_scale;

    // Transform and project vertex from 3D world-space to 2D screen-space
    gl_Position = projection * view * vec4(world_pos, 1.0);
}
