import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PricingStates } from "./_parts/pricing-states";
import { BillingStates } from "./_parts/billing-states";
import { ProfileStates } from "./_parts/profile-states";
import {
  Box,
  Download,
  Ellipsis,
  Heart,
  House,
  Image as ImageIcon,
  LogOut,
  Mail,
  Pencil,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  User,
  Zap,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { ActionCard } from "@/components/ui/action-card";
import { AppHeader, AvatarButton } from "@/components/ui/app-header";
import { Barcode } from "@/components/ui/barcode";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { CornerFrame } from "@/components/ui/corner-frame";
import { Divider } from "@/components/ui/divider";
import { Dropzone } from "@/components/ui/dropzone";
import { IconButton } from "@/components/ui/icon-button";
import { ImageTile } from "@/components/ui/image-tile";
import { LogoMark } from "@/components/ui/logo";
import { Panel } from "@/components/ui/panel";
import { PasswordField } from "@/components/ui/password-field";
import { PromptField } from "@/components/ui/prompt-field";
import { SideNav, SideNavButton, SideNavLink } from "@/components/ui/side-nav";
import { Tag } from "@/components/ui/tag";
import { TextField } from "@/components/ui/text-field";
import { MessageBubble, NoPromptNote } from "@/components/studio/message-bubble";
import { productPhotoHint, productPhotoRule } from "@/lib/studio/rules";
// placeholders: cropped from design board
import avatar from "@/public/design-system/avatar.jpg";
import lily from "@/public/design-system/lily.jpg";
import perfume from "@/public/design-system/perfume.jpg";
import silk from "@/public/design-system/silk.jpg";
import { DialogDemo } from "./_parts/dialog-demo";
import { DropzoneStates } from "./_parts/dropzone-states";
import { ExtraTokens } from "./_parts/extra-tokens";
import { Hero } from "./_parts/hero";
import { SpacingScale } from "./_parts/spacing-scale";
import { Swatch } from "./_parts/swatch";
import { TypeSpecimen } from "./_parts/type-specimen";
import { EditStates } from "./_parts/edit-states";
import { PreviewStates } from "./_parts/preview-states";
import { TeamStates } from "./_parts/team-states";
import { VariationStates } from "./_parts/variation-states";

/** Only titled in development, so the production 404 does not name the page. */
export function generateMetadata(): Metadata {
  return process.env.NODE_ENV === "development" ? { title: "Design system · AdMuse" } : {};
}

const ratios = [
  { value: "1:1", label: "1:1" },
  { value: "4:5", label: "4:5" },
  { value: "16:9", label: "16:9" },
];

/** Development only: compare the components with the design board. */
export default function DesignSystemPage() {
  if (process.env.NODE_ENV !== "development") notFound();

  return (
    <main className="mx-auto flex w-full max-w-362 flex-col gap-4 px-4 py-4 md:gap-5 md:px-7">
      {/* sample values: the real header gets these from Clerk and entitlements */}
      <AppHeader active="pricing" plan={{ planName: "Pro", left: 186 }} account={<AvatarButton src={avatar} name="Sample user" />} />

      <div className="md:my-1">
        <Hero />
      </div>

      <div className="grid gap-4 md:grid-cols-[minmax(0,573fr)_minmax(0,795fr)] md:gap-5">
        <Panel title="Color palette">
          <div className="grid grid-cols-3 gap-4 md:grid-cols-5">
            <Swatch name="Cream" hex="#FAF6ED" fill="bg-cream" bordered />
            <Swatch name="Ink" hex="#0B0F1A" fill="bg-ink" />
            <Swatch name="Mint" hex="#CDEFE4" fill="bg-mint" />
            <Swatch name="Teal" hex="#6ECFC0" fill="bg-teal" />
            <Swatch name="Yellow" hex="#FFD45C" fill="bg-yellow" />
          </div>
        </Panel>
        <Panel title="Typography">
          <TypeSpecimen />
        </Panel>
      </div>

      <div className="grid gap-4 md:grid-cols-[minmax(0,388fr)_minmax(0,306fr)_minmax(0,316fr)_minmax(0,318fr)] md:gap-5">
        <Panel title="Buttons">
          <div className="grid grid-cols-[172fr_157fr] gap-x-3 gap-y-3">
            <Button variant="primary" icon={Sparkles} iconFilled>
              Primary
            </Button>
            <Button variant="action" icon={Zap}>
              Action
            </Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="secondary" icon={Download}>
              Export
            </Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="secondary" icon={Plus}>
              Add
            </Button>
          </div>
        </Panel>

        <Panel title="Pills / Tags" inset="sm">
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-5">
              <Tag tone="mint" icon={Zap}>
                Pro
              </Tag>
              <Tag tone="sand">Free</Tag>
              <Tag tone="outline">New</Tag>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Tag tone="outline" size="sm" dot>
                AI enhanced
              </Tag>
              <Tag tone="outline" size="sm" icon={Box}>
                Generated
              </Tag>
            </div>
            <ChoiceChips label="Aspect ratio" options={ratios} defaultValue="1:1" />
          </div>
        </Panel>

        <Panel title="Form elements" inset="sm">
          <div className="flex flex-col gap-3.5">
            <TextField label="Email address" icon={Mail} type="email" placeholder="Email address" autoComplete="email" />
            <PasswordField label="Password" defaultValue="admuse12" autoComplete="current-password" />
            <Checkbox defaultChecked className="mt-0.5 pl-2">
              Remember me
            </Checkbox>
          </div>
        </Panel>

        <Panel title="Cards / Containers">
          <ActionCard href="/studio" icon={ImageIcon} title="Generate Ad" description="Create product ads with AI." className="md:-mx-3.5" />
        </Panel>
      </div>

      <div className="grid gap-4 md:grid-cols-[minmax(0,400fr)_minmax(0,278fr)_minmax(0,328fr)_minmax(0,324fr)] md:gap-5">
        <Panel title="Image styles">
          <div className="grid h-34 grid-cols-[131fr_109fr_96fr] gap-2.5">
            <ImageTile src={perfume} alt="Placeholder: a perfume bottle on pale blue" />
            <ImageTile src={lily} alt="Placeholder: a white lily" />
            <ImageTile src={silk} alt="Placeholder: draped white silk" />
          </div>
        </Panel>

        <Panel title="Navigation">
          <SideNav label="Account" className="-mt-2 md:-mx-1">
            <SideNavLink href="/studio" icon={House} active>
              Home
            </SideNavLink>
            <SideNavLink href="/billing" icon={Zap}>
              Plan &amp; Billing
            </SideNavLink>
            <SideNavLink href="/preferences" icon={SlidersHorizontal}>
              Preferences
            </SideNavLink>
            <SideNavButton icon={LogOut}>Sign Out</SideNavButton>
          </SideNav>
        </Panel>

        <Panel title="Other elements">
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap gap-2.5">
              <IconButton icon={Upload} label="Upload" />
              <IconButton icon={Download} label="Download" />
              <IconButton icon={Pencil} label="Edit" />
              <IconButton icon={Trash2} label="Delete" />
              <IconButton icon={Heart} label="Favorite" />
            </div>
            <Divider />
            <div className="flex items-center justify-between gap-6 px-1">
              <CornerFrame arm="sm" className="h-14.5 w-19" />
              <Barcode seed="admuse-other" bars={40} className="h-9 w-36.5" />
            </div>
          </div>
        </Panel>

        <Panel title="Spacing" suffix="(8PT SYSTEM)">
          <SpacingScale />
        </Panel>
      </div>

      <Panel title="States" suffix="(not on the board)">
        <div className="grid gap-6 md:grid-cols-4">
          <div className="flex flex-col gap-3">
            <Button variant="primary" icon={Sparkles} iconFilled loading>
              Generating
            </Button>
            <Button variant="action" icon={Zap} disabled>
              Action
            </Button>
            <Button variant="secondary" disabled>
              Secondary
            </Button>
            <Button variant="ghost" disabled>
              Ghost
            </Button>
          </div>
          <div className="flex flex-col gap-3">
            <TextField label="Email address" icon={Mail} type="email" defaultValue="not-an-email" invalid message="Enter a valid email address." />
            <TextField label="Email address, disabled" icon={Mail} placeholder="Email address" disabled />
            <PasswordField label="Password, disabled" defaultValue="admuse12" disabled />
          </div>
          <div className="flex flex-col gap-3">
            <Checkbox>Remember me (unchecked)</Checkbox>
            <Checkbox defaultChecked disabled>
              Remember me (disabled)
            </Checkbox>
            <ChoiceChips
              label="Aspect ratio, 16:9 disabled"
              options={[ratios[0], ratios[1], { ...ratios[2], disabled: true }]}
              defaultValue="4:5"
            />
            <div className="flex gap-3">
              <IconButton icon={Upload} label="Upload, disabled" disabled />
              <IconButton icon={Heart} label="Favorite" />
            </div>
          </div>
          <SideNav label="States">
            <SideNavLink href="/preferences" icon={SlidersHorizontal}>
              Inactive link
            </SideNavLink>
            <SideNavButton icon={LogOut} disabled>
              Disabled
            </SideNavButton>
          </SideNav>
        </div>
      </Panel>

      <Panel title="Studio pieces" suffix="(plan 02)">
        <div className="grid gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_minmax(0,4fr)]">
          <Panel label="Untitled panel with a corner frame" inset="frame" className="h-full">
            <CornerFrame corners={["tr", "bl", "br"]} className="flex h-full flex-col gap-4 p-4 md:p-5">
              <Tag tone="wash" icon={Zap} className="self-start">
                AI product ad generator
              </Tag>
              <div className="flex items-center gap-3">
                <Avatar icon={User} alt="You" className="size-10" />
                <Avatar tone="paper" alt="AdMuse" className="size-10">
                  <LogoMark size="sm" />
                </Avatar>
              </div>
              <PromptField label="Prompt" placeholder="Describe your next edit…" />
              <PromptField label="Prompt, disabled" placeholder="Disabled" disabled />
              <PromptField label="Prompt, optional" placeholder="Describe your ad, or leave it blank" allowEmpty />
              <MessageBubble from="user">
                <NoPromptNote />
              </MessageBubble>
            </CornerFrame>
          </Panel>
          <div className="flex flex-col gap-4">
            <Dropzone title="Drop a product photo" hint={productPhotoHint} rule={productPhotoRule} />
            <Dropzone title="Drop a product photo" hint="Disabled" rule={productPhotoRule} disabled />
            <DropzoneStates />
            <div className="flex flex-wrap items-center gap-3">
              <Button size="sm" icon={Upload}>
                Small
              </Button>
              <Button>Medium</Button>
              <Button variant="ghost" size="lg" icon={Plus}>
                Large
              </Button>
            </div>
            <div className="flex items-center gap-3">
              <IconButton tone="bare" icon={Ellipsis} label="Chat options" />
              <IconButton tone="bare" icon={Ellipsis} label="Chat options, disabled" disabled />
              <DialogDemo />
            </div>
          </div>
          <div className="grid grid-cols-3 content-start gap-3">
            <ImageTile src={perfume} aspect="square" alt="Placeholder: a perfume bottle, square" />
            <ImageTile src={perfume} aspect="9/10" alt="Placeholder: a perfume bottle, 9 by 10" />
            <ImageTile src={perfume} aspect="4/5" alt="Placeholder: a perfume bottle, 4 by 5" />
            <ImageTile src={perfume} aspect="16/9" alt="Placeholder: a perfume bottle, 16 by 9" className="col-span-3" />
          </div>
        </div>
      </Panel>

      <Panel title="Variation tiles" suffix="(not on the board)">
        <VariationStates />
      </Panel>

      <Panel title="Edits and versions" suffix="(plan 08, not on the board)">
        <EditStates />
      </Panel>

      <Panel title="Headline, resize and download" suffix="(plan 10, not on the board)">
        <PreviewStates />
      </Panel>

      <Panel title="Teams" suffix="(plan 09, not on the board)">
        <TeamStates />
      </Panel>

      <Panel title="Pricing" suffix="(plan 11, not on the board)">
        <PricingStates />
      </Panel>

      <Panel title="Billing" suffix="(plan 12, not on the board)">
        <BillingStates />
      </Panel>

      <Panel title="Profile" suffix="(plan 13, not on the board)">
        <ProfileStates />
      </Panel>

      <Panel title="Tokens" suffix="(not on the board)">
        <ExtraTokens />
      </Panel>
    </main>
  );
}
