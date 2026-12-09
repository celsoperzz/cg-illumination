#version 300 es
precision mediump float;

// Input
in vec3 model_position;
in vec3 model_normal;
in vec2 model_uv;

// Uniforms
// material
uniform vec3 mat_color;
uniform vec3 mat_specular;
uniform float mat_shininess;
uniform sampler2D mat_texture;
// camera
uniform vec3 camera_position;
// lights
uniform vec3 ambient; // Ia
uniform int num_lights;
uniform vec3 light_positions[8];
uniform vec3 light_colors[8]; // Ip

// Output
out vec4 FragColor;

void main() {
    // Material color = object color * texture color
    vec3 model_color = mat_color * texture(mat_texture, model_uv).rgb;

    // Interpolated normals are no longer unit length, so re-normalize
    vec3 N = normalize(model_normal);
    vec3 V = normalize(camera_position - model_position);

    vec3 diffuse = vec3(0.0);
    vec3 specular = vec3(0.0);

    // Sum the contribution of every point light (max 8)
    for (int i = 0; i < 8; i++) {
        if (i >= num_lights) break;

        vec3 L = normalize(light_positions[i] - model_position);
        float n_dot_l = max(dot(N, L), 0.0);
        diffuse += light_colors[i] * n_dot_l;

        // Only add a highlight when the light is actually in front of the surface
        if (n_dot_l > 0.0) {
            vec3 R = normalize(reflect(-L, N)); // R = 2(N.L)N - L
            float r_dot_v = max(dot(R, V), 0.0);
            specular += light_colors[i] * pow(r_dot_v, mat_shininess);
        }
    }

    // I = Ia*Ka + Ip*Kd*(N.L) + Ip*Ks*(R.V)^n   (Ka = Kd = material color)
    vec3 color = ambient * model_color
               + diffuse * model_color
               + specular * mat_specular;

    FragColor = vec4(min(color, vec3(1.0)), 1.0);
}
