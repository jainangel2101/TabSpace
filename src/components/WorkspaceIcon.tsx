import {
  BookOpen,
  Briefcase,
  Code2,
  Coffee,
  Compass,
  FlaskConical,
  Folder,
  Globe2,
  GraduationCap,
  Layers3,
  PenTool,
  Plane,
  Rocket,
  Shield,
  Sparkles,
  Terminal,
} from "lucide-react";

interface WorkspaceIconProps {
  name: string;
  size?: number;
}

export function WorkspaceIcon({ name, size = 16 }: WorkspaceIconProps) {
  switch (name) {
    case "code":
      return <Code2 size={size} />;
    case "book-open":
      return <BookOpen size={size} />;
    case "coffee":
      return <Coffee size={size} />;
    case "briefcase":
      return <Briefcase size={size} />;
    case "graduation-cap":
      return <GraduationCap size={size} />;
    case "compass":
      return <Compass size={size} />;
    case "layers":
      return <Layers3 size={size} />;
    case "rocket":
      return <Rocket size={size} />;
    case "sparkles":
      return <Sparkles size={size} />;
    case "globe":
      return <Globe2 size={size} />;
    case "pen-tool":
      return <PenTool size={size} />;
    case "terminal":
      return <Terminal size={size} />;
    case "flask-conical":
      return <FlaskConical size={size} />;
    case "plane":
      return <Plane size={size} />;
    case "shield":
      return <Shield size={size} />;
    default:
      return <Folder size={size} />;
  }
}
