// 纯生成逻辑：评级 -> 区间内随机分数 + 预设通用评语。
// 不依赖浏览器，单独可测。
//
// 分数区间按学校页面公示的档位设定，并避开系统提示"慎用"的 98-100：
//   优+ ≥95，90≤优<95；85≤良+<90，80≤良<85；70≤中等<80
// 本脚本三档映射：优=[90,95]，良=[80,89]，中=[70,79]。

export const GRADES = ['优', '良', '中'];

export const DEFAULT_RANGES = {
  优: [90, 95],
  良: [80, 89],
  中: [70, 79],
};

// 默认通用评语池，按档次分组。每句都在 20 字以上（页面要求 20-500 字）。
export const DEFAULT_COMMENTS = {
  优: [
    '老师备课充分，讲授条理清晰，重点突出，课堂节奏把握得当，学习体验很好。',
    '教学内容充实，讲解深入浅出，善于结合实例帮助我们理解难点，收获良多。',
    '课堂互动氛围好，老师耐心解答问题，对同学的学习帮助很大，非常推荐。',
    '授课思路清晰，逻辑严密，能够引导我们主动思考，课程学下来很有价值。',
    '老师认真负责，教学方式灵活，课堂效率高，是一门很值得上的课程。',
    '知识讲解准确透彻，课件准备认真，课后答疑及时细致，整体效果优秀。',
    '课堂内容安排合理，理论联系实际，激发了我对本课程的学习兴趣。',
    '老师教学方式生动，善于启发思考，对待同学热情耐心，课堂效果很好。',
  ],
  良: [
    '老师备课认真，讲授内容完整，课堂整体效果良好，能够完成教学目标。',
    '教学内容安排合理，讲解清楚，条理较清晰，整体学习体验不错。',
    '课堂秩序良好，老师按时上下课，对同学的问题能给予耐心解答。',
    '课程讲授条理较清晰，课件准备充分，基本掌握了课程的主要内容。',
    '老师态度认真负责，课堂讲解细致，课堂氛围较好，整体收获不错。',
    '教学内容充实，课堂节奏平稳，能够跟上老师的上课思路与进度。',
    '老师耐心细致，课堂讲解认真，课程安排比较合理，学习效果良好。',
    '课堂氛围较好，老师讲解清楚，课程组织有序，完成了本学期教学任务。',
  ],
  中: [
    '老师能够按时完成教学任务，课堂内容基本完整，教学秩序正常。',
    '课程讲授按计划进行，内容基本覆盖大纲要求，能够跟上教学进度。',
    '老师上课认真，课堂纪律良好，整体教学秩序正常，完成了教学任务。',
    '教学内容基本清楚，课堂节奏较为平稳，基本掌握了课程主要内容。',
    '老师态度温和，对同学的问题能够作答，课堂氛围尚可，整体情况正常。',
    '课程安排基本合理，讲授内容完整，完成了本学期的各项教学任务。',
  ],
};

const MIN_COMMENT = 20;
const MAX_COMMENT = 500;

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickOne(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * 为一位老师生成四项分数与评语。
 * @param {{name:string, grade?:string}} teacher
 * @param {object} options { ranges, comments, fieldCount }
 * @returns {{name:string, grade:string, scores:number[], comment:string}}
 */
export function generateOne(teacher, options = {}) {
  const grade = GRADES.includes(teacher.grade) ? teacher.grade : '优';
  const ranges = { ...DEFAULT_RANGES, ...(options.ranges || {}) };
  // 配置里写空数组 = 用内置评语池；只有非空数组才覆盖
  const custom = options.comments || {};
  const comments = {};
  for (const g of GRADES) {
    comments[g] = Array.isArray(custom[g]) && custom[g].length ? custom[g] : DEFAULT_COMMENTS[g];
  }
  const [min, max] = ranges[grade];
  const pool = (comments[grade] || []).filter((s) => typeof s === 'string' && s.trim());
  const fieldCount = options.fieldCount || 4;

  if (pool.length === 0) throw new Error(`评语池为空：${grade}`);
  if (!Number.isInteger(min) || !Number.isInteger(max) || min > max || min < 0 || max > 100) {
    throw new Error(`分数区间非法：${grade} [${min}, ${max}]`);
  }

  let comment = pickOne(pool).trim();
  if (comment.length < MIN_COMMENT) {
    comment = `${comment} 总体来说，本课程的教学安排比较合理，本人有所收获。`;
  }
  if (comment.length > MAX_COMMENT) comment = comment.slice(0, MAX_COMMENT);

  // 四项分数各自独立随机，落在同一档区间内。
  const scores = Array.from({ length: fieldCount }, () => randInt(min, max));
  return { name: teacher.name, grade, scores, comment };
}

export function generateAll(teachers, options = {}) {
  if (!Array.isArray(teachers)) throw new Error('teachers 必须是数组');
  return teachers.map((t) => generateOne(t, options));
}
