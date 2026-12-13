package cn.zhiji;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

@TableName("zh_user")
class Account {
    @TableId(type = IdType.AUTO)
    public Long id;
    public String username;
    public String loginKey;
    public String passwordHash;
}

@Mapper
interface UserMapper extends BaseMapper<Account> {
    @Select("SELECT id, username, password_hash FROM zh_user WHERE login_key = #{key}")
    Account byName(@Param("key") String key);

    @Insert("INSERT INTO zh_journal(user_id, goal) VALUES(#{id}, '')")
    void initializeJournal(@Param("id") long id);
}
