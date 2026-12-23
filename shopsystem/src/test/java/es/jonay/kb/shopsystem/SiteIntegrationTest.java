package es.jonay.kb.shopsystem;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithAnonymousUser;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/** Cada test se deshace al terminar: así todos ven el contenido inicial que carga la migración. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestDatabase.class)
@Transactional
@WithMockUser(username = "admin@test", roles = "ADMIN")
class SiteIntegrationTest {

    private static final String CTX = "/kiosco";

    @Autowired
    private MockMvc mvc;

    private ResultActions send(MockHttpServletRequestBuilder b, String body) throws Exception {
        return mvc.perform(b.contextPath(CTX).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private JsonNode page(String path) throws Exception {
        return new ObjectMapper().readTree(mvc.perform(get(CTX + path).contextPath(CTX)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8));
    }

    @Test
    @WithAnonymousUser
    void porDefectoLaWebTieneLasDiecisieteSeccionesDeSiempre() throws Exception {
        JsonNode page = page("/site/public");
        assertThat(page.get("sections")).hasSize(17);
        assertThat(page.get("sections").get(0).get("title").asText()).isEqualTo("Artículos Novedad");
        assertThat(page.get("sections").get(2).get("lines").get(1).get("style").asText()).isEqualTo("HIGHLIGHT");
        assertThat(page.get("sections").get(13).get("lines").get(3).get("link").asText()).startsWith("mailto:");
        assertThat(page.get("sections").get(16).get("title").asText()).isEqualTo("La tienda de Maca");
        assertThat(page.get("header").get("sectionsTitle").asText()).isEqualTo("Novedades y secciones");
        mvc.perform(get(CTX + "/site/public").contextPath(CTX)).andExpect(header().string("Cache-Control", "no-store"));

        // La gestión exige sesión.
        mvc.perform(get(CTX + "/site/").contextPath(CTX)).andExpect(status().isUnauthorized());
        send(post(CTX + "/site/sections"), "{}").andExpect(status().isUnauthorized());
        send(put(CTX + "/site/header"), "{}").andExpect(status().isUnauthorized());
    }

    @Test
    void editarPonerFotosOcultarReordenarYBorrar() throws Exception {
        JsonNode all = page("/site/").get("sections");
        long first = all.get(0).get("id").asLong();
        send(post(CTX + "/site/sections"), """
                {"id":%d,"title":" Cromos ","tag":"","icon":"sparkles","visible":true,
                 "lines":[{"text":"Ya están aquí","style":"HIGHLIGHT","link":"https://example.com/x"},{"text":"   "}],
                 "images":[{"name":"cromo_a.png","caption":"Portada","link":"https://example.com/a"},{"name":"cromo_b.png"}]}""".formatted(first))
                .andExpect(status().isOk()).andExpect(jsonPath("$.title").value("Cromos"))
                .andExpect(jsonPath("$.tag").doesNotExist())
                .andExpect(jsonPath("$.lines.length()").value(1))
                .andExpect(jsonPath("$.images[0].caption").value("Portada"))
                .andExpect(jsonPath("$.images[0].link").value("https://example.com/a"))
                .andExpect(jsonPath("$.images[1].link").doesNotExist());
        // Guardar otra vez con sus mismas fotos no choca consigo misma.
        send(post(CTX + "/site/sections"), """
                {"id":%d,"title":"Cromos","icon":"sparkles","images":[{"name":"cromo_b.png"}]}""".formatted(first))
                .andExpect(status().isOk());

        // Una foto de la portada no la puede usar otra sección, ni la cabecera, ni una noticia.
        send(post(CTX + "/site/sections"), "{\"title\":\"Otra\",\"icon\":\"gem\",\"images\":[{\"name\":\"cromo_b.png\"}]}")
                .andExpect(status().isConflict());
        send(post(CTX + "/news/"), "{\"title\":\"X\",\"body\":\"Y\",\"image\":\"cromo_b.png\"}").andExpect(status().isConflict());
        send(post(CTX + "/site/sections"), "{\"title\":\"Otra\",\"icon\":\"gem\",\"images\":[{\"name\":\"cromo_b_png\"}]}")
                .andExpect(status().isOk()); // nombre parecido, no igual

        long hidden = all.get(1).get("id").asLong();
        send(post(CTX + "/site/sections"), "{\"id\":%d,\"title\":\"Plantas\",\"icon\":\"sprout\",\"visible\":false}".formatted(hidden))
                .andExpect(status().isOk());
        assertThat(page("/site/public").get("sections")).hasSize(17); // 17 + 1 nueva - 1 oculta
        assertThat(page("/site/").get("sections")).hasSize(18);

        StringBuilder order = new StringBuilder();
        JsonNode now = page("/site/").get("sections");
        for (int i = now.size() - 1; i >= 0; i--) {
            order.append(order.isEmpty() ? "[" : ",").append(now.get(i).get("id").asLong());
        }
        send(put(CTX + "/site/sections/order"), order + "]").andExpect(status().isOk())
                .andExpect(jsonPath("$[0].title").value("Otra")).andExpect(jsonPath("$[17].id").value(first));
        send(put(CTX + "/site/sections/order"), "[" + first + "]").andExpect(status().isBadRequest());

        mvc.perform(delete(CTX + "/site/sections/" + first).contextPath(CTX)).andExpect(status().isNoContent());
        mvc.perform(delete(CTX + "/site/sections/" + first).contextPath(CTX)).andExpect(status().isNotFound());
    }

    @Test
    void datosNoValidos() throws Exception {
        for (String bad : new String[] { "{\"icon\":\"gem\"}", "{\"title\":\"X\"}", "{\"title\":\"X\",\"icon\":\"../x\"}",
                "{\"title\":\"X\",\"icon\":\"gem\",\"lines\":[{\"text\":\"a\",\"link\":\"javascript:alert(1)\"}]}",
                "{\"title\":\"X\",\"icon\":\"gem\",\"images\":[{\"name\":\"a.png\",\"link\":\"javascript:alert(1)\"}]}",
                "{\"title\":\"X\",\"icon\":\"gem\",\"lines\":[{\"text\":\"a\",\"style\":\"ENORME\"}]}" }) {
            send(post(CTX + "/site/sections"), bad).andExpect(status().isBadRequest());
        }
        send(post(CTX + "/site/sections"), "{\"id\":999999,\"title\":\"X\",\"icon\":\"gem\"}").andExpect(status().isNotFound());
    }

    @Test
    void cabecera() throws Exception {
        send(put(CTX + "/site/header"), """
                {"subtitle":"Hola","location":"Aquí","sectionsTitle":"Lo nuevo","image":"fachada.jpg"}""")
                .andExpect(status().isOk());
        JsonNode h = page("/site/public").get("header");
        assertThat(h.get("sectionsTitle").asText()).isEqualTo("Lo nuevo");
        assertThat(h.get("image").asText()).isEqualTo("fachada.jpg");
        send(put(CTX + "/site/header"), "{\"subtitle\":\"\",\"location\":\"Aquí\",\"sectionsTitle\":\"X\"}")
                .andExpect(status().isBadRequest());
    }
}
