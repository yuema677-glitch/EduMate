import React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
const variants = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors",
  {
    variants: {
      variant: { default: "primary", outline: "outlineBtn", ghost: "ghost" },
    },
    defaultVariants: { variant: "outline" },
  },
);
export function Button({ asChild = false, variant, ...props }: any) {
  const C = asChild ? Slot : "button";
  return <C className={variants({ variant })} {...props} />;
}
export const names: any = {
  students: "学生",
  teachers: "教师",
  guardians: "家长",
  student_guardians: "关联家长",
  tasks: "待办",
  exam_scores: "成绩",
  student_memories: "记忆",
  student_summaries: "阶段摘要",
  communication_records: "沟通",
  course_schedules: "课程",
  renewal_records: "续费",
  message_templates: "话术",
  lesson_transactions: "课时",
  attachments: "附件",
};
export const stages =
  "暂未跟进 需要跟进 已初步沟通 家长考虑中 等待确认 已续费 暂不续费 已结课".split(
    " ",
  );
export const fields: any = {
  students:
    "姓名* 学号 昵称 性别 年级 学校 班级 电话 报名日期 在读状态 结课日期 标签 置顶 微信备注 企微备注 科目 任课老师 当前成绩 目标成绩 薄弱点 学习习惯 作业 课堂表现 老师评价 学习意愿 阶段目标 有效期 单价 班型 固定上课时间 可用时间 补课情况 请假情况 历史报名 重要事件# 备注# 自定义字段#",
  teachers: "姓名* 科目 电话 可用时间 备注#",
  guardians: "称呼* 电话 微信 企微备注 联系时间 沟通偏好 关注重点 历史诉求# 备注#",
  student_guardians: "家长* 关系 主要对象",
  tasks: "sid 内容*# 截止日期 提醒 优先级 周期 任务状态 来源",
  exam_scores: "sid* 日期* 科目* 分数* 满分 备注",
  student_memories: "sid* 日期 分类 性质 确认 内容*# 来源",
  student_summaries: "sid* 日期 内容*#",
  communication_records: "sid* 日期时间 发送人* 内容*#",
  course_schedules:
    "sid* 教师* 科目* 日期* 开始* 结束* 课时* 教室 形式 状态 每周重复 备注#",
  renewal_records:
    "sid* 日期* 阶段 顾虑 需求 未解决问题 下次跟进日期 金额 沟通记录#",
  message_templates: "标题* 分类名 收藏 内容*#",
  lesson_transactions: "sid* 类型 变动* 原因*",
};
export const options: any = {
  在读状态: ["在读", "暂停", "结课", "归档"],
  置顶: ["否", "是"],
  主要对象: ["是", "否"],
  收藏: ["否", "是"],
  优先级: ["普通", "紧急", "低"],
  周期: ["无", "每天", "每周", "每月"],
  任务状态: ["待办", "待确认", "已完成"],
  性质: ["用户描述", "事实", "AI 推测"],
  确认: ["待确认", "已确认", "忽略"],
  形式: ["线下", "线上"],
  状态: ["已安排", "待确认", "补课", "请假", "调课", "固定"],
  阶段: stages,
  类型: ["购买", "赠送", "冻结", "恢复", "退课", "调整"],
  主题: ["浅色", "深色", "跟随系统"],
  表情: ["禁止", "允许"],
  云端: ["关闭", "允许"],
  后台: ["关闭", "开启"],
  自启: ["关闭", "开启"],
  自动备份: ["关闭", "每天"],
  服务商: ["DeepSeek", "通义千问", "豆包", "智谱 GLM", "自定义", "Ollama"],
};
export const label = (s: any) =>
  s ? s.姓名 + " · " + (s.学号 || s.科目 || s.id.slice(0, 6)) : "未关联";
export function Form({ spec, x, set, d }: any) {
  let choices = {
    ...options,
    sid: d.students.map((s) => [s.id, label(s)]),
    教师: d.teachers.map((s) => [s.id, label(s)]),
    家长: d.guardians.map((s) => [
      s.id,
      s.称呼 + " " + (s.电话 || s.id.slice(0, 5)),
    ]),
  };
  return (
    <div className="form">
      {spec
        .split(" ")
        .filter(Boolean)
        .map((raw) => {
          let k = raw.replace(/[*#]/g, ""),
            many = raw.includes("#"),
            arr = choices[k],
            type =
              k.endsWith("日期") || ["日期", "有效期"].includes(k)
                ? "date"
                : ["开始", "结束"].includes(k)
                  ? "time"
                  : ["提醒", "日期时间"].includes(k)
                    ? "datetime-local"
                    : /^(金额|单价|课时|分数|满分|变动|每周重复|温度|最大输出|预算|锁定分钟|输入单价|输出单价)$/.test(
                          k,
                        )
                      ? "number"
                      : /密码|Key/.test(k)
                        ? "password"
                        : "text";
          let props = {
            value: x[k] ?? "",
            required: raw.includes("*"),
            onChange: (e) => set({ ...x, [k]: e.target.value }),
            placeholder: (
              {
                学号: "留空自动生成",
                可用时间: "09:00-12:00,14:00-20:00",
                每周重复: "追加次数，最多 52",
                自定义字段: "每行填写 字段名=值",
                变动: "调整可填负数",
                锁定分钟: "0 关闭",
                输入单价: "元 / 百万 Token",
                输出单价: "元 / 百万 Token",
              } as any
            )[k],
          };
          return (
            <label key={k} className={many ? "wide" : ""}>
              {k === "sid" ? "学生" : k}
              {props.required ? " *" : ""}
              {arr ? (
                <select {...props} disabled={k === "sid" && !!x.id}>
                  <option value="">请选择</option>
                  {arr.map((a) => (
                    <option
                      key={typeof a === "string" ? a : a[0]}
                      value={typeof a === "string" ? a : a[0]}
                    >
                      {typeof a === "string" ? a : a[1]}
                    </option>
                  ))}
                </select>
              ) : many ? (
                <textarea {...props} />
              ) : (
                <input
                  {...props}
                  type={type}
                  step={k === "每周重复" ? 1 : "any"}
                  min={k === "变动" ? undefined : k === "课时" ? 0.01 : 0}
                  max={k === "每周重复" ? 52 : k === "温度" ? 2 : undefined}
                />
              )}
            </label>
          );
        })}
    </div>
  );
}

