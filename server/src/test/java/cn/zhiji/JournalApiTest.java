package cn.zhiji;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties={
    "spring.datasource.url=jdbc:h2:mem:zhijitest;MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
    "spring.datasource.username=sa", "spring.datasource.password=",
    "zhiji.jwt-secret=00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff"
})
@AutoConfigureMockMvc
class JournalApiTest {
    @Autowired MockMvc api;
    @Autowired ObjectMapper json;
    String account(String name) throws Exception {
        var r=api.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsBytes(Map.of("username",name,"password","test-password-only"))))
            .andExpect(status().isOk()).andReturn();
        return "Bearer "+json.readTree(r.getResponse().getContentAsByteArray()).get("token").asText();
    }
    Journal sample(int minutes) {
        var primary=new Skill("s","精剪","剪辑",null,"a","再试一次",null);
        var secondary=new Skill("b","调色","摄影",1L,null,"",null);
        var note=new Entry("a","练习了节奏","2020-01-02",1L,1L,"s",List.of("b"),minutes,"");
        return new Journal("旅行短片",List.of(primary,secondary),List.of(note),"s");
    }
    org.springframework.test.web.servlet.ResultActions save(String token,Journal j,long rev,boolean keep) throws Exception {
        return api.perform(put("/api/journal").header("Authorization",token).contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsBytes(Map.of("data",j,"rev",rev,"keepPrevious",keep))));
    }
    @Test void securityAndRegistration() throws Exception {
        api.perform(get("/api/journal")).andExpect(status().isUnauthorized());
        account("测试账号");
        api.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
              .content(json.writeValueAsBytes(Map.of("username","测试账号","password","test-password-only"))))
              .andExpect(status().isConflict());
        api.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
              .content(json.writeValueAsBytes(Map.of("username","测试账号","password","different-password"))))
              .andExpect(status().isUnauthorized());
    }
    @Test void independentAccountsAndImport() throws Exception {
        String a=account("ownerA"),b=account("ownerB");
        save(a,sample(17),0,false).andExpect(status().isOk());
        save(b,sample(40),0,false).andExpect(status().isOk());
        save(a,sample(33),0,false).andExpect(status().isConflict());
        save(a,sample(1600),1,false).andExpect(status().isBadRequest());
        save(a,new Journal("new",List.of(),List.of(),null),1,true).andExpect(status().isOk());
        api.perform(get("/api/journal/previous").header("Authorization",a))
            .andExpect(jsonPath("$.data.entries[0].minutes").value(17))
            .andExpect(jsonPath("$.data.entries[0].related[0]").value("b"));
        api.perform(get("/api/journal").header("Authorization",b))
            .andExpect(jsonPath("$.data.entries[0].minutes").value(40))
            .andExpect(jsonPath("$.hasPrevious").value(false));
    }
}
