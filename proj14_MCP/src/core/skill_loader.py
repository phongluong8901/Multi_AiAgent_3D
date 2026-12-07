import os
import re


class SkillLoader:
    def __init__(self, skills_dir: str = "skills"):
        self.skills_dir = os.path.abspath(skills_dir)
        self.skills: dict[str, dict] = {}
        self.reload()

    def reload(self) -> dict[str, dict]:
        self.skills.clear()
        if not os.path.isdir(self.skills_dir):
            return self.skills
        for entry in sorted(os.scandir(self.skills_dir), key=lambda e: e.name.lower()):
            if not entry.is_dir():
                continue
            skill_md = os.path.join(entry.path, "SKILL.md")
            if not os.path.isfile(skill_md):
                continue
            with open(skill_md, "r", encoding="utf-8") as f:
                raw = f.read()
            meta, body = self._parse_frontmatter(raw)
            name = meta.get("name") or entry.name
            self.skills[name] = {
                "name": name,
                "description": meta.get("description", ""),
                "servers": meta.get("servers", ""),
                "path": skill_md,
                "content": body.strip(),
            }
        return self.skills

    @staticmethod
    def _parse_frontmatter(raw: str) -> tuple[dict[str, str], str]:
        m = re.match(r"^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$", raw)
        if not m:
            return {}, raw
        meta: dict[str, str] = {}
        for line in m.group(1).splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                meta[k.strip().lower()] = v.strip().strip('"').strip("'")
        return meta, m.group(2)

    def list_summary(self) -> list[dict]:
        return [
            {
                "name": s["name"],
                "description": s["description"],
                "servers": s["servers"],
            }
            for s in self.skills.values()
        ]

    def get_skill_content(self, skill_name: str) -> str:
        s = self.skills.get(skill_name.strip())
        if not s:
            available = ", ".join(self.skills.keys()) or "(khong co)"
            return f"Khong tim thay skill '{skill_name}'. Cac skill hien co: {available}"
        return f"# Skill: {s['name']}\n{s['content']}"

    def build_system_prompt_block(self) -> str:
        if not self.skills:
            return ""
        lines = [
            "Cac Skills (quy trinh chuan) hien co trong he thong (goi tool 'load_skill' khi yeu cau khop):"
        ]
        for s in self.skills.values():
            lines.append(f"- {s['name']}: {s['description']}")
        return "\n".join(lines)
