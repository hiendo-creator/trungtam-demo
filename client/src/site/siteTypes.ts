// Public website (homepage + blog) data model.
//
// Firestore layout (all writes go through /api/fn so Meta is touched and
// permissions live in one place; the client only reads):
//   posts/{id}         PostMeta    - light card data, safe to list
//   postContents/{id}  { html }    - the article body, read on the post page only
//   site/home          SiteHome    - every editable block of the homepage
//   media/{id}         MediaItem   - image library (Cloudinary), editors only

export type PostStatus = "draft" | "published";

export interface PostMeta {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  coverUrl: string;
  tags: string[];
  status: PostStatus;
  featured: boolean;
  seoTitle: string;
  seoDescription: string;
  readMinutes: number;
  authorId: string;
  authorName: string;
  /** millis; 0 while never published */
  publishedAt: number;
  updateAt: number;
  createAt: number;
}

export interface PostInput {
  id?: string;
  title: string;
  slug?: string;
  excerpt: string;
  coverUrl: string;
  tags: string[];
  status: PostStatus;
  featured: boolean;
  seoTitle: string;
  seoDescription: string;
  contentHtml: string;
}

export interface MediaItem {
  id: string;
  url: string;
  publicId: string;
  name: string;
  width: number;
  height: number;
  bytes: number;
  createAt: number;
}

export interface SiteStat {
  value: string;
  label: string;
}

export interface SiteProgram {
  title: string;
  body: string;
  imageUrl: string;
}

export interface SiteStep {
  title: string;
  body: string;
}

export interface SiteTeamMember {
  name: string;
  title: string;
  photoUrl: string;
  years: string;
  credentials: string[];
}

export interface SiteTestimonial {
  quote: string;
  author: string;
  relation: string;
  imageUrl?: string;
}

export interface SiteGalleryItem {
  imageUrl: string;
  caption: string;
}

export interface SiteParentGallery {
  title: string;
  intro: string;
  items: SiteGalleryItem[];
}

export interface SiteTeacherShare {
  quote: string;
  author: string;
  role: string;
  photoUrl: string;
}

export interface SiteVideo {
  url: string;
  title: string;
}

export interface SiteContact {
  address: string;
  phone: string;
  zalo: string;
  email: string;
  facebook: string;
  youtube: string;
  tiktok: string;
  hours: string;
  /** Google Maps "Nhúng bản đồ" src URL */
  mapEmbedUrl: string;
}

export interface SiteHome {
  hero: {
    eyebrow: string;
    title: string;
    highlight: string;
    subtitle: string;
    imageUrl: string;
  };
  stats: SiteStat[];
  about: {
    title: string;
    body: string;
    points: string[];
    imageUrl: string;
  };
  programs: SiteProgram[];
  steps: SiteStep[];
  team: SiteTeamMember[];
  teacherShares: SiteTeacherShare[];
  parentGallery: SiteParentGallery;
  testimonials: SiteTestimonial[];
  videos: SiteVideo[];
  contact: SiteContact;
}
