import {
  Award,
  Blocks,
  BriefcaseBusiness,
  FileText,
  FlaskConical,
  FolderCode,
  GitBranch,
  GraduationCap,
  House,
  Layers,
  Mail,
  UserRound,
  Users,
} from "lucide-react";

import { FaGithub } from "react-icons/fa6";

import type {
  NavigationIconName,
} from "@/types/navigation";

const NAVIGATION_ICONS = {
  home: House,

  about: UserRound,

  experience: BriefcaseBusiness,

  skills: Layers,

  projects: FolderCode,

  contributions: GitBranch,

  research: FlaskConical,

  github: FaGithub,

  education: GraduationCap,

  credentials: Award,

  leadership: Users,

  services: Blocks,

  resume: FileText,

  contact: Mail,

  privacy: FileText,
} as const satisfies Record<
  NavigationIconName,
  unknown
>;

interface NavigationIconProps {
  readonly name: NavigationIconName;

  readonly size?: number;

  readonly className?: string;
}

export default function NavigationIcon({
  name,
  size = 20,
  className,
}: NavigationIconProps) {
  const Icon = NAVIGATION_ICONS[name];

  return (
    <Icon
      size={size}
      className={className}
      aria-hidden="true"
      focusable="false"
    />
  );
}
