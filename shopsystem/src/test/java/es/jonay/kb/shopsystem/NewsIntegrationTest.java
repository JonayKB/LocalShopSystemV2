package es.jonay.kb.shopsystem;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.context.support.WithAnonymousUser;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.fasterxml.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestDatabase.class)
@WithMockUser(username = "admin@test", roles = "ADMIN")
class NewsIntegrationTest {

    private static final String CTX = "/kiosco";

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JdbcTemplate jdbc;

    private MockHttpServletRequestBuilder at(MockHttpServletRequestBuilder b) {
        return b.contextPath(CTX);
    }

    private ResultActions saveNews(String body) throws Exception {
        return mvc.perform(at(post(CTX + "/news/")).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private long idOf(ResultActions r) throws Exception {
        return new ObjectMapper().readTree(r.andReturn().getResponse().getContentAsString()).get("id").asLong();
    }

    @BeforeEach
    void clean() {
        jdbc.execute("DELETE FROM news");
    }

    @Test
    void crearEditarOcultarYBorrar() throws Exception {
        long first = idOf(saveNews("{\"title\":\"  Llegan los cocos \",\"body\":\"Al mejor precio\",\"image\":\"coco.png\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Llegan los cocos"))
                .andExpect(jsonPath("$.published").value(true))
                .andExpect(jsonPath("$.createdAt").exists()));
        long second = idOf(saveNews("{\"title\":\"Oculta\",\"body\":\"Borrador\",\"published\":false}")
                .andExpect(status().isOk()));

        // El panel ve las dos (la más reciente primero); la web solo la publicada.
        mvc.perform(at(get(CTX + "/news/"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(second));
        mvc.perform(at(get(CTX + "/news/public"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(first));

        saveNews("{\"id\":%d,\"title\":\"Oculta\",\"body\":\"Ya visible\",\"published\":true}".formatted(second))
                .andExpect(status().isOk()).andExpect(jsonPath("$.body").value("Ya visible"));
        mvc.perform(at(get(CTX + "/news/public"))).andExpect(jsonPath("$.length()").value(2));

        mvc.perform(at(delete(CTX + "/news/" + first))).andExpect(status().isNoContent());
        mvc.perform(at(delete(CTX + "/news/" + first))).andExpect(status().isNotFound());
        mvc.perform(at(get(CTX + "/news/public"))).andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void reordenarCambiaElOrdenDeLaWebYLasNuevasVanArriba() throws Exception {
        long a = idOf(saveNews("{\"title\":\"A\",\"body\":\"x\"}"));
        long b = idOf(saveNews("{\"title\":\"B\",\"body\":\"x\"}"));
        long c = idOf(saveNews("{\"title\":\"C\",\"body\":\"x\"}"));
        // Por defecto, la más nueva primero
        mvc.perform(at(get(CTX + "/news/public"))).andExpect(jsonPath("$[0].id").value(c))
                .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("no-store")));

        reorder("[%d,%d,%d]".formatted(a, c, b)).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(a)).andExpect(jsonPath("$[2].id").value(b));
        mvc.perform(at(get(CTX + "/news/public"))).andExpect(jsonPath("$[0].id").value(a))
                .andExpect(jsonPath("$[1].id").value(c)).andExpect(jsonPath("$[2].id").value(b));

        // Editar no mueve la noticia; una nueva entra arriba del todo
        saveNews("{\"id\":%d,\"title\":\"B2\",\"body\":\"y\"}".formatted(b)).andExpect(status().isOk());
        long d = idOf(saveNews("{\"title\":\"D\",\"body\":\"x\"}"));
        mvc.perform(at(get(CTX + "/news/"))).andExpect(jsonPath("$[0].id").value(d))
                .andExpect(jsonPath("$[1].id").value(a)).andExpect(jsonPath("$[3].id").value(b));

        // Lista incompleta, repetida o con ids que no existen: rechazada
        reorder("[%d,%d,%d]".formatted(a, b, c)).andExpect(status().isBadRequest());
        reorder("[%d,%d,%d,%d]".formatted(a, a, b, c)).andExpect(status().isBadRequest());
        reorder("[%d,%d,%d,999999]".formatted(a, b, c)).andExpect(status().isBadRequest());
    }

    private ResultActions reorder(String ids) throws Exception {
        return mvc.perform(at(put(CTX + "/news/order")).contentType(MediaType.APPLICATION_JSON).content(ids));
    }

    @Test
    void validaCamposEImagenUnica() throws Exception {
        saveNews("{\"title\":\" \",\"body\":\"x\"}").andExpect(status().isBadRequest());
        saveNews("{\"title\":\"x\",\"body\":\"\"}").andExpect(status().isBadRequest());
        saveNews("{\"title\":\"" + "a".repeat(161) + "\",\"body\":\"x\"}").andExpect(status().isBadRequest());
        saveNews("{\"id\":999999,\"title\":\"x\",\"body\":\"x\"}").andExpect(status().isNotFound());

        saveNews("{\"title\":\"A\",\"body\":\"x\",\"image\":\"misma.png\"}").andExpect(status().isOk());
        saveNews("{\"title\":\"B\",\"body\":\"x\",\"image\":\"misma.png\"}").andExpect(status().is4xxClientError());
    }

    @Test
    @WithAnonymousUser
    void visitanteSoloLeeLasPublicadas() throws Exception {
        mvc.perform(at(get(CTX + "/news/public"))).andExpect(status().isOk());
        mvc.perform(at(get(CTX + "/news/"))).andExpect(status().isUnauthorized());
        saveNews("{\"title\":\"x\",\"body\":\"x\"}").andExpect(status().isUnauthorized());
        mvc.perform(at(delete(CTX + "/news/1"))).andExpect(status().isUnauthorized());
        mvc.perform(at(put(CTX + "/news/order")).contentType(MediaType.APPLICATION_JSON).content("[]"))
                .andExpect(status().isUnauthorized());
    }
}
