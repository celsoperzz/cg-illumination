#version 300 es
precision mediump float;

// Input
in vec2 model_uv;
in vec3 diffuse_illum;
in vec3 specular_illum;

// Uniforms
// material
uniform vec3 mat_color;
uniform vec3 mat_specular;
uniform sampler2D mat_texture;
// light from environment
uniform vec3 ambient; // Ia

// Output
out vec4 FragColor;

void main() {
    vec3 model_color = mat_color * texture(mat_texture, model_uv).rgb;

    // calculate ambient illumination
    // formula: ia * ka
    vec3 ambient_color = ambient * model_color;

    // calculate diffuse illumination
    // formula: ip * kd * max(dot(n, l), 0)
    vec3 diffuse_color = diffuse_illum * model_color;

    // calculate specular illumination
    // formula: ip * ks * max(dot(r, v), 0)^shininess
    vec3 specular_color = specular_illum * mat_specular;

    // combine ambient, diffuse and specular illumination
    // formula: i = i_ambient + i_diffuse + i_specular
    vec3 final_color = ambient_color + diffuse_color + specular_color;
    
    // Color
    // object's final color after applying ambient, diffuse, and specular illumination
    FragColor = vec4(final_color, 1.0);
}
