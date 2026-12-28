import { SiteHome } from "./siteTypes";

// Nội dung mặc định cho phiên bản Trung tâm Demo (dùng thử cho các trường / trung tâm).
// Admin và biên tập viên có thể chỉnh sửa trực tiếp trong "Quản lý trang web".

export const DEFAULT_HOME: SiteHome = {
  hero: {
    eyebrow: "Trung tâm Hỗ trợ Phát triển Giáo dục Hòa nhập Demo",
    title: "Mỗi bước tiến nhỏ của con là một",
    highlight: "niềm hạnh phúc",
    subtitle:
      "Hệ thống hỗ trợ đánh giá, xây dựng kế hoạch can thiệp cá nhân 1:1, theo dõi tiến bộ hằng tháng và đồng hành cùng gia đình trẻ có nhu cầu đặc biệt.",
    imageUrl: "/site/art-giaotiep.webp",
  },
  stats: [
    { value: "15", label: "lĩnh vực phát triển trong ngân hàng mục tiêu" },
    { value: "500+", label: "mục tiêu can thiệp sắp theo trình tự phát triển" },
    { value: "5 mức", label: "hỗ trợ ghi nhận chi tiết theo từng buổi học" },
    { value: "Hằng tháng", label: "báo cáo tiến bộ & biểu đồ cho phụ huynh" },
  ],
  about: {
    title: "Can thiệp cá nhân, thấy rõ từng bước tiến",
    body:
      "Mỗi trẻ có một kế hoạch can thiệp riêng, chia theo lĩnh vực, kỹ năng và mục tiêu cụ thể. Sau mỗi buổi học, giáo viên ghi lại mức hỗ trợ trẻ cần, từ cô cầm tay làm cùng đến khi con tự làm được. Nhờ vậy, gia đình biết con đã tiến bộ ở đâu và cần luyện thêm điều gì.",
    points: [
      "Đánh giá đầu vào và lập lộ trình can thiệp cá nhân hóa",
      "Kế hoạch can thiệp được quản lý chuyên môn xem và duyệt",
      "Ngân hàng hơn 500 mục tiêu, chia theo 15 lĩnh vực phát triển",
      "Báo cáo tiến bộ hằng tháng có biểu đồ radar & Cổng phụ huynh trực tuyến",
    ],
    imageUrl: "/site/art-nhanthuc.webp",
  },
  programs: [
    {
      title: "Đánh giá & lập kế hoạch",
      body: "Đánh giá khả năng hiện tại của trẻ, từ đó xây dựng kế hoạch can thiệp cá nhân với mục tiêu rõ ràng.",
      imageUrl: "/site/art-nhanthuc.webp",
    },
    {
      title: "Can thiệp cá nhân 1:1",
      body: "Giáo viên làm việc riêng với trẻ theo kế hoạch, giảm dần mức hỗ trợ cho đến khi con tự thực hiện được.",
      imageUrl: "/site/art-kynangbatchuoc.webp",
    },
    {
      title: "Ngôn ngữ & giao tiếp",
      body: "Kích hoạt âm lời nói, phát triển ngôn ngữ hiểu và diễn đạt, sử dụng giao tiếp tăng cường và thay thế (AAC) khi cần.",
      imageUrl: "/site/art-ngonngudiendat.webp",
    },
    {
      title: "Kỹ năng xã hội & học nhóm",
      body: "Trẻ tập chơi cùng bạn, chờ lượt, chia sẻ và hợp tác trong các nhóm nhỏ có giáo viên dẫn dắt.",
      imageUrl: "/site/art-canthiepnhomnho.webp",
    },
    {
      title: "Chuẩn bị vào lớp 1",
      body: "Rèn kỹ năng tiền học đường: ngồi học, làm theo hướng dẫn, cầm bút, nhận biết chữ và số.",
      imageUrl: "/site/art-tienhocduong.webp",
    },
    {
      title: "Đồng hành cùng phụ huynh",
      body: "Kết nối gia đình qua Cổng phụ huynh, bài tập về nhà và trao đổi trực tiếp hằng ngày.",
      imageUrl: "/site/art-kynangxahoi.webp",
    },
  ],
  steps: [
    {
      title: "Gặp gỡ & đánh giá",
      body: "Gia đình trao đổi với giáo viên, trẻ được quan sát và đánh giá khả năng ban đầu.",
    },
    {
      title: "Lập kế hoạch cá nhân",
      body: "Chọn mục tiêu theo từng lĩnh vực và kỹ năng; quản lý chuyên môn xem và duyệt kế hoạch.",
    },
    {
      title: "Can thiệp hằng ngày",
      body: "Giáo viên dạy theo kế hoạch và ghi nhận mức hỗ trợ trẻ cần sau mỗi buổi.",
    },
    {
      title: "Báo cáo tiến bộ",
      body: "Cuối tháng, gia đình nhận báo cáo kết quả từng mục tiêu và biểu đồ tiến bộ theo lĩnh vực.",
    },
  ],
  team: [],
  teacherShares: [],
  parentGallery: {
    title: "",
    intro: "",
    items: [],
  },
  testimonials: [],
  videos: [],
  contact: {
    address: "Đang cập nhật địa chỉ trung tâm",
    phone: "",
    zalo: "",
    email: "admin@trungtamdemo.vn",
    facebook: "",
    youtube: "",
    tiktok: "",
    hours: "Thứ 2 – Thứ 7: 07:30 – 17:30",
    mapEmbedUrl: "",
  },
};

/** Fill any block the stored document lacks with its default. */
export function mergeHome(stored: Partial<SiteHome> | null | undefined): SiteHome {
  if (!stored) return DEFAULT_HOME;
  const sc = stored.contact || ({} as Partial<SiteHome["contact"]>);
  return {
    hero: { ...DEFAULT_HOME.hero, ...(stored.hero || {}) },
    stats: Array.isArray(stored.stats) ? stored.stats : DEFAULT_HOME.stats,
    about: { ...DEFAULT_HOME.about, ...(stored.about || {}) },
    programs: Array.isArray(stored.programs) ? stored.programs : DEFAULT_HOME.programs,
    steps: Array.isArray(stored.steps) ? stored.steps : DEFAULT_HOME.steps,
    team: Array.isArray(stored.team) ? stored.team : DEFAULT_HOME.team,
    teacherShares: Array.isArray(stored.teacherShares) ? stored.teacherShares : DEFAULT_HOME.teacherShares,
    parentGallery: stored.parentGallery
      ? {
          title: stored.parentGallery.title ?? DEFAULT_HOME.parentGallery.title,
          intro: stored.parentGallery.intro ?? DEFAULT_HOME.parentGallery.intro,
          items: Array.isArray(stored.parentGallery.items)
            ? stored.parentGallery.items
            : DEFAULT_HOME.parentGallery.items,
        }
      : DEFAULT_HOME.parentGallery,
    testimonials: Array.isArray(stored.testimonials) ? stored.testimonials : [],
    videos: Array.isArray(stored.videos) ? stored.videos : [],
    contact: {
      ...DEFAULT_HOME.contact,
      ...sc,
    },
  };
}
