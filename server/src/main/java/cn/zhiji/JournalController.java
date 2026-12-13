package cn.zhiji;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

import static cn.zhiji.ApiException.require;

@RestController
@RequestMapping("/api/journal")
public class JournalController {
    private final JdbcTemplate db;
    private final ObjectMapper json;
    JournalController(JdbcTemplate db, ObjectMapper json) { this.db = db; this.json = json; }

    record Head(long rev, String goal, String last, boolean hasPrevious) {}
    record State(long rev, Journal data, boolean hasPrevious) {}
    record Save(Long rev, Journal data, Boolean keepPrevious) {}
    record Previous(Journal data) {}

    private Head head(long uid, boolean lock) {
        var heads = db.query("SELECT rev,goal,last_skill_id,previous_data IS NOT NULL FROM zh_journal WHERE user_id=?"
            + (lock ? " FOR UPDATE" : ""), (rs,row) -> new Head(rs.getLong(1),rs.getString(2),
                rs.getString(3),rs.getBoolean(4)),uid);
        if (heads.isEmpty()) throw new ApiException(HttpStatus.UNAUTHORIZED, "登录已失效，请重新登录。");
        return heads.get(0);
    }

    private Journal read(long uid, Head head) {
        if (head.rev()==0) return null;
        var skills = db.query("SELECT * FROM zh_skill WHERE user_id=? ORDER BY position_no",
            (rs,i)->new Skill(rs.getString("id"),rs.getString("skill_name"),rs.getString("category_name"),
                rs.getObject("mastered_at",Long.class),rs.getString("featured_id"),rs.getString("next_practice"),
                rs.getObject("archived_at",Long.class)),uid);
        var refs = new HashMap<String,List<String>>();
        db.query("SELECT entry_id,skill_id FROM zh_related WHERE user_id=? ORDER BY entry_id,position_no",
            rs -> { refs.computeIfAbsent(rs.getString(1), key -> new ArrayList<>()).add(rs.getString(2)); }, uid);
        var entries = db.query("SELECT * FROM zh_entry WHERE user_id=? ORDER BY position_no",
            (rs,i)->new Entry(rs.getString("id"),rs.getString("body"),rs.getString("study_day"),
                rs.getLong("created_at"),rs.getLong("updated_at"),rs.getString("skill_id"),
                refs.getOrDefault(rs.getString("id"),List.of()),rs.getObject("minutes",Integer.class),
                rs.getString("work_url")),uid);
        return new Journal(head.goal(),skills,entries,head.last());
    }

    @GetMapping
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public State get(@AuthenticationPrincipal Jwt jwt) {
        long uid=Long.parseLong(jwt.getSubject());
        Head h=head(uid,false);
        return new State(h.rev(),read(uid,h),h.hasPrevious());
    }

    @GetMapping("/previous")
    public Previous previous(@AuthenticationPrincipal Jwt jwt) throws JsonProcessingException {
        String saved=db.queryForObject("SELECT previous_data FROM zh_journal WHERE user_id=?",
            String.class,Long.parseLong(jwt.getSubject()));
        return new Previous(saved==null?null:json.readValue(saved,Journal.class));
    }

    @PutMapping
    @Transactional(rollbackFor=Exception.class)
    public State save(@AuthenticationPrincipal Jwt jwt,@RequestBody Save request) throws JsonProcessingException {
        long uid=Long.parseLong(jwt.getSubject());
        require(request.rev()!=null && request.keepPrevious()!=null && request.data()!=null,"缺少版本或学习数据。");
        Journal next=request.data();
        next.validate();
        Head h=head(uid,true);
        if(h.rev()!=request.rev()) throw new ApiException(HttpStatus.CONFLICT,
            "其他页面已经保存了新记录。请先复制未保存的内容，再刷新页面。");
        Journal old=read(uid,h);
        boolean backup=request.keepPrevious() && old!=null;
        if(backup)db.update("UPDATE zh_journal SET previous_data=? WHERE user_id=?",json.writeValueAsString(old),uid);
        persist(uid,old==null?new Journal("",List.of(),List.of(),null):old,next);
        db.update("UPDATE zh_journal SET goal=?,last_skill_id=?,rev=rev+1 WHERE user_id=?",
            next.goal(),next.lastSkillId(),uid);
        return new State(h.rev()+1,next,backup||h.hasPrevious());
    }

    private static <T> Map<String,T> index(List<T> items, Function<T,String> key) {
        return items.stream().collect(Collectors.toMap(key, Function.identity()));
    }

    // Serialize only changes to the owner's rows. No shared global IDs, even for imported journals.
    private void persist(long owner, Journal old, Journal next) {
        var priorGroups=old.skills().stream().map(Skill::group).collect(Collectors.toSet());
        var groups=next.skills().stream().map(Skill::group).collect(Collectors.toSet());
        for(String g:groups)if(!priorGroups.contains(g))
            db.update("INSERT INTO zh_category(user_id,category_name) VALUES(?,?)",owner,g);
        var priorSkills=index(old.skills(),Skill::id);
        for(int i=0;i<next.skills().size();i++){
            Skill s=next.skills().get(i);
            Skill prior=priorSkills.remove(s.id());
            if(i<old.skills().size()&&s.equals(old.skills().get(i)))continue;
            if(prior==null)
                db.update("INSERT INTO zh_skill(user_id,id,position_no,skill_name,category_name,mastered_at,featured_id,next_practice,archived_at) VALUES(?,?,?,?,?,?,?,?,?)",
                    owner,s.id(),i,s.name(),s.group(),s.masteredAt(),s.featuredId(),s.next(),s.archivedAt());
            else
                db.update("UPDATE zh_skill SET position_no=?,skill_name=?,category_name=?,mastered_at=?,featured_id=?,next_practice=?,archived_at=? WHERE user_id=? AND id=?",
                    i,s.name(),s.group(),s.masteredAt(),s.featuredId(),s.next(),s.archivedAt(),owner,s.id());
        }
        var priorEntries=index(old.entries(),Entry::id);
        for(int i=0;i<next.entries().size();i++){
            Entry e=next.entries().get(i);
            Entry prior=priorEntries.remove(e.id());
            if(i<old.entries().size()&&e.equals(old.entries().get(i)))continue;
            if(prior==null)
                db.update("INSERT INTO zh_entry(user_id,id,position_no,body,study_day,created_at,updated_at,skill_id,minutes,work_url) VALUES(?,?,?,?,?,?,?,?,?,?)",
                    owner,e.id(),i,e.body(),e.day(),e.createdAt(),e.updatedAt(),e.skillId(),e.minutes(),e.url());
            else
                db.update("UPDATE zh_entry SET position_no=?,body=?,study_day=?,created_at=?,updated_at=?,skill_id=?,minutes=?,work_url=? WHERE user_id=? AND id=?",
                    i,e.body(),e.day(),e.createdAt(),e.updatedAt(),e.skillId(),e.minutes(),e.url(),owner,e.id());
            if(prior==null||!prior.related().equals(e.related())){
                if(prior!=null)db.update("DELETE FROM zh_related WHERE user_id=? AND entry_id=?",owner,e.id());
                for(int n=0;n<e.related().size();n++)
                    db.update("INSERT INTO zh_related(user_id,entry_id,skill_id,position_no) VALUES(?,?,?,?)",
                        owner,e.id(),e.related().get(n),n);
            }
        }
        for(String id:priorEntries.keySet()) db.update("DELETE FROM zh_entry WHERE user_id=? AND id=?",owner,id);
        for(String id:priorSkills.keySet()) db.update("DELETE FROM zh_skill WHERE user_id=? AND id=?",owner,id);
        for(String g:priorGroups)if(!groups.contains(g))
            db.update("DELETE FROM zh_category WHERE user_id=? AND category_name=?",owner,g);
    }
}
