package cn.zhiji;

import java.net.URI;
import java.text.Normalizer;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;

import static cn.zhiji.ApiException.require;

record Skill(String id, String name, String group, Long masteredAt, String featuredId, String next, Long archivedAt) {}
record Entry(String id, String body, String day, Long createdAt, Long updatedAt,
             String skillId, List<String> related, Integer minutes, String url) {}

record Journal(String goal, List<Skill> skills, List<Entry> entries, String lastSkillId) {
    private static void text(String s, int limit, boolean empty, String field) {
        require(s != null && (empty || !s.isBlank()) && s.length() <= limit, field + "为空或过长。");
    }

    private static void time(Long n) {
        require(n == null || (n >= 0 && n <= 8640000000000000L), "时间戳无效。");
    }

    private static void id(String value) {
        text(value, 160, false, "编号");
        require(value.equals(value.strip()), "编号不能包含首尾空格。");
    }

    private static void url(String value) {
        text(value, 8000, true, "作品链接");
        if (value.isEmpty()) return;
        try {
            var uri = URI.create(value);
            if (("https".equalsIgnoreCase(uri.getScheme()) || "http".equalsIgnoreCase(uri.getScheme()))
                    && uri.getRawAuthority() != null && !uri.getRawAuthority().isBlank()) return;
        } catch (IllegalArgumentException ignored) {}
        require(false, "作品链接只支持完整的 http 或 https 地址。");
    }

    void validate() {
        text(goal, 2000, true, "目标");
        require(skills != null && entries != null && skills.size() <= 5000 && entries.size() <= 50000,
            "技能或记录清单缺失，或超出单个学习空间容量。");
        var bySkill = new HashMap<String,Skill>();
        var byEntry = new HashMap<String,Entry>();
        var names = new HashSet<List<String>>();
        for (Skill s : skills) {
            require(s != null, "技能为空。");
            id(s.id());
            text(s.name(), 256, false, "技能名");
            text(s.group(), 256, false, "方向");
            text(s.next(), 5000, true, "下次练习");
            time(s.masteredAt());
            time(s.archivedAt());
            require(bySkill.put(s.id(), s) == null, "技能编号重复。");
            var key = List.of(s.name(),s.group()).stream()
                .map(v -> Normalizer.normalize(v.strip(), Normalizer.Form.NFKC).toLowerCase(Locale.ROOT)).toList();
            require(names.add(key), "同一方向不能有同名技能。");
        }
        var now = LocalDate.now(ZoneId.of("Asia/Shanghai"));
        for (Entry e : entries) {
            require(e != null, "条目为空。");
            id(e.id());
            text(e.body(), 100000, false, "记录正文");
            time(e.createdAt());
            time(e.updatedAt());
            require(e.createdAt() != null && e.updatedAt() != null, "记录需要创建和修改时间。");
            url(e.url());
            require(e.minutes() == null || e.minutes() >= 1 && e.minutes() <= 1440, "用时应在 1 到 1440 分钟之间。");
            require(e.day() != null && e.day().matches("[0-9]{4}-[0-9]{2}-[0-9]{2}"), "学习日期格式有误。");
            try {
                var day = LocalDate.parse(e.day());
                require(day.getYear() > 0 && !day.isAfter(now), "请填写今天或过去的日期。");
            } catch (java.time.DateTimeException ex) {
                require(false, "学习日期无效。");
            }
            require(byEntry.put(e.id(),e) == null, "学习记录编号重复。");
            require(e.skillId() == null || bySkill.containsKey(e.skillId()), "主练技能不存在。");
            require(e.related() != null, "缺少关联列表。");
            var seen = new HashSet<String>();
            for (var relation : e.related()) {
                require(bySkill.containsKey(relation) && !relation.equals(e.skillId()) && seen.add(relation),
                    "关联技能不存在或重复。");
            }
        }
        for (var s : skills) {
            if (s.featuredId() == null) continue;
            var entry = byEntry.get(s.featuredId());
            require(entry != null && s.id().equals(entry.skillId()), "代表作必须是此技能的主练记录。");
        }
        if (lastSkillId != null) {
            var last = bySkill.get(lastSkillId);
            require(last != null && last.archivedAt() == null, "最近的技能不存在或已归档。");
        }
    }
}
