/**
 * 财务管理页面本地演示数据（非真实账务，禁止用于对账）
 *
 * 用途：经营收益、资金支出两个页面在接口接入前，用本地数据演示页面效果。
 * 接入方式：接口上线后删除本文件，并把两个页面的 import 与 mock 逻辑替换为接口返回即可。
 *
 * 数据口径（与页面公式一致）：
 *   派单金额 = 打手分成 + 俱乐部分成
 *   平台收益 = 下单金额 - 派单金额 - 退款金额（页面展示的是净额）
 *   platformProfitBeforeRefund 存的是“下单 - 派单”，退款在页面派生时统一冲减
 *   提现已从平台收益中扣过，不重复计入成本
 *
 * 页面已去掉“实际收益”，如需恢复：实际收益 = 平台收益 - 平台加价支出
 */

function pad(value) {
  return String(value).padStart(2, '0');
}

/**
 * 生成 N 天前的日期时间字符串，保证演示数据始终落在近期，
 * 不会因为写死日期而落到默认“本月”筛选范围之外。
 */
function daysAgo(days, time = '10:00:00') {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${time}`;
}

/**
 * 经营收益：6 个渠道的经营数据
 * 每个渠道内部满足 派单 = 打手 + 俱乐部、平台收益 = 下单 - 派单、实际收益 = 平台收益 - 退款
 */
export const MOCK_PROFIT_CHANNELS = [
  {
    channelCode: 'WECOM', channelName: '企微',
    orderCount: 320, orderAmount: 48000, dispatchAmount: 33600,
    playerShareAmount: 23520, clubShareAmount: 10080,
    platformProfitBeforeRefund: 14400, refundAmount: 600, refundCount: 2,
    expenseAmount: 200, expenseCount: 1,
    withdrawalAmount: 11000, withdrawalSuccessAmount: 8000,
    withdrawalProcessingAmount: 3000, withdrawalFailedAmount: 0,
    playerCount: 18, clubCount: 6,
  },
  {
    channelCode: 'WECHAT', channelName: '微信',
    orderCount: 210, orderAmount: 30000, dispatchAmount: 20400,
    playerShareAmount: 14280, clubShareAmount: 6120,
    platformProfitBeforeRefund: 9600, refundAmount: 300, refundCount: 1,
    expenseAmount: 50, expenseCount: 1,
    withdrawalAmount: 7500, withdrawalSuccessAmount: 6000,
    withdrawalProcessingAmount: 0, withdrawalFailedAmount: 1500,
    playerCount: 12, clubCount: 5,
  },
  {
    channelCode: 'ALIPAY', channelName: '支付宝',
    orderCount: 86, orderAmount: 12000, dispatchAmount: 8160,
    playerShareAmount: 5712, clubShareAmount: 2448,
    platformProfitBeforeRefund: 3840, refundAmount: 0, refundCount: 0,
    expenseAmount: 0, expenseCount: 0,
    withdrawalAmount: 1200, withdrawalSuccessAmount: 1200,
    withdrawalProcessingAmount: 0, withdrawalFailedAmount: 0,
    playerCount: 5, clubCount: 3,
  },
  {
    channelCode: 'XIAOHONGSHU', channelName: '小红书',
    orderCount: 168, orderAmount: 24000, dispatchAmount: 16800,
    playerShareAmount: 11760, clubShareAmount: 5040,
    platformProfitBeforeRefund: 7200, refundAmount: 480, refundCount: 2,
    expenseAmount: 80, expenseCount: 1,
    withdrawalAmount: 4800, withdrawalSuccessAmount: 4000,
    withdrawalProcessingAmount: 800, withdrawalFailedAmount: 0,
    playerCount: 9, clubCount: 4,
  },
  {
    channelCode: 'DOUYIN', channelName: '抖音',
    orderCount: 400, orderAmount: 60000, dispatchAmount: 39000,
    playerShareAmount: 27300, clubShareAmount: 11700,
    platformProfitBeforeRefund: 21000, refundAmount: 1200, refundCount: 4,
    expenseAmount: 120, expenseCount: 1,
    withdrawalAmount: 24500, withdrawalSuccessAmount: 22000,
    withdrawalProcessingAmount: 2500, withdrawalFailedAmount: 0,
    playerCount: 21, clubCount: 6,
  },
  {
    channelCode: 'DAI_LIANTONG', channelName: '代练通',
    orderCount: 40, orderAmount: 6000, dispatchAmount: 4500,
    playerShareAmount: 3150, clubShareAmount: 1350,
    platformProfitBeforeRefund: 1500, refundAmount: 0, refundCount: 0,
    expenseAmount: 30, expenseCount: 1,
    withdrawalAmount: 4000, withdrawalSuccessAmount: 4000,
    withdrawalProcessingAmount: 0, withdrawalFailedAmount: 0,
    playerCount: 3, clubCount: 2,
  },
];

/** 全渠道时的打手/俱乐部去重数量（同一人可能跨多个渠道，不能按渠道累加） */
export const MOCK_PROFIT_PARTY_TOTALS = { playerCount: 43, clubCount: 6 };

/** 演示用的俱乐部与打手（筛选下拉和明细里的归属一致） */
export const MOCK_CLUBS = [
  { id: 100020, name: 'pc/弘博电竞' },
  { id: 100021, name: 'pc/星耀电竞' },
  { id: 100022, name: 'pc/夜航电竞' },
];

export const MOCK_PLAYERS = [
  { id: 100228, name: 'pc/小福', clubId: 100020 },
  { id: 100231, name: 'pc/阿七', clubId: 100021 },
  { id: 100245, name: 'pc/老K', clubId: 100022 },
];

/**
 * 资金支出明细：24 条，共 56060.00
 * 支出 5 笔 480.00 + 退款 9 笔 2580.00 + 提现 10 笔 53000.00（成功 45200 / 处理中 6300 / 失败 1500）
 * 与经营收益页的退款、支出、提现金额完全对得上。
 */
export const MOCK_FUND_RECORDS = [
  {
    id: 1, bizType: 'EXPENSE',
    channelCode: 'DAI_LIANTONG', channelName: '代练通', amount: 30,
    counterpartyType: 'PLATFORM', counterpartyName: '代练通平台',
    clubId: null, playerId: null, orderNo: null, thirdOrderNo: null,
    status: 'SUCCESS', expenseTypeText: '平台手续费',
    reason: '代练通代练订单平台抽成结算', receiverAccount: null,
    occurredAt: daysAgo(1, '11:30:00'),
  },
  {
    id: 2, bizType: 'WITHDRAWAL',
    channelCode: 'DAI_LIANTONG', channelName: '代练通', amount: 4000,
    counterpartyType: 'CLUB', counterpartyName: 'pc/夜航电竞',
    clubId: 100022, playerId: null, orderNo: null, thirdOrderNo: null,
    status: 'SUCCESS', expenseTypeText: null,
    reason: '俱乐部余额提现', receiverAccount: '139****6620',
    occurredAt: daysAgo(1, '15:20:00'),
  },
  {
    id: 3, bizType: 'EXPENSE',
    channelCode: 'WECHAT', channelName: '微信', amount: 50,
    counterpartyType: 'PLATFORM', counterpartyName: '微信支付',
    clubId: null, playerId: null, orderNo: null, thirdOrderNo: null,
    status: 'SUCCESS', expenseTypeText: '客服话费',
    reason: '客服对外电话话费充值', receiverAccount: null,
    occurredAt: daysAgo(2, '16:12:00'),
  },
  {
    id: 4, bizType: 'WITHDRAWAL',
    channelCode: 'DOUYIN', channelName: '抖音', amount: 2500,
    counterpartyType: 'CLUB', counterpartyName: 'pc/弘博电竞',
    clubId: 100020, playerId: null, orderNo: null, thirdOrderNo: null,
    status: 'PROCESSING', expenseTypeText: null,
    reason: '俱乐部余额提现，等待审核打款', receiverAccount: '138****3092',
    occurredAt: daysAgo(2, '14:40:00'),
  },
  {
    id: 5, bizType: 'REFUND',
    channelCode: 'DOUYIN', channelName: '抖音', amount: 300,
    counterpartyType: 'CUSTOMER', counterpartyName: '客户-王先生',
    clubId: 100020, playerId: 100228,
    orderNo: 'WL202612040031', thirdOrderNo: 'DY202612040031',
    status: 'SUCCESS', expenseTypeText: null,
    reason: '客户取消订单，全额退回', receiverAccount: null,
    occurredAt: daysAgo(2, '11:05:00'),
  },
  {
    id: 6, bizType: 'WITHDRAWAL',
    channelCode: 'WECHAT', channelName: '微信', amount: 1500,
    counterpartyType: 'PLAYER', counterpartyName: 'pc/阿七',
    clubId: 100021, playerId: 100231, orderNo: null, thirdOrderNo: null,
    status: 'FAILED', expenseTypeText: null,
    reason: '微信收款账户姓名与实名不一致，打款失败', receiverAccount: '137****8815',
    occurredAt: daysAgo(3, '18:30:00'),
  },
  {
    id: 7, bizType: 'EXPENSE',
    channelCode: 'XIAOHONGSHU', channelName: '小红书', amount: 80,
    counterpartyType: 'PLATFORM', counterpartyName: '素材服务商',
    clubId: null, playerId: null, orderNo: null, thirdOrderNo: null,
    status: 'SUCCESS', expenseTypeText: '素材制作',
    reason: '渠道投放素材剪辑制作费', receiverAccount: null,
    occurredAt: daysAgo(3, '09:40:00'),
  },
  {
    id: 8, bizType: 'REFUND',
    channelCode: 'DOUYIN', channelName: '抖音', amount: 300,
    counterpartyType: 'CUSTOMER', counterpartyName: '客户-李女士',
    clubId: 100020, playerId: 100228,
    orderNo: 'WL202612030117', thirdOrderNo: 'DY202612030117',
    status: 'SUCCESS', expenseTypeText: null,
    reason: '客户对服务不满意，协商部分退款', receiverAccount: null,
    occurredAt: daysAgo(3, '10:15:00'),
  },
  {
    id: 9, bizType: 'WITHDRAWAL',
    channelCode: 'DOUYIN', channelName: '抖音', amount: 22000,
    counterpartyType: 'CLUB', counterpartyName: 'pc/弘博电竞',
    clubId: 100020, playerId: null, orderNo: null, thirdOrderNo: null,
    status: 'SUCCESS', expenseTypeText: null,
    reason: '俱乐部月度分成提现', receiverAccount: '138****3092',
    occurredAt: daysAgo(4, '20:10:00'),
  },
  {
    id: 10, bizType: 'EXPENSE',
    channelCode: 'DOUYIN', channelName: '抖音', amount: 120,
    counterpartyType: 'PLATFORM', counterpartyName: '巨量引擎',
    clubId: null, playerId: null, orderNo: null, thirdOrderNo: null,
    status: 'SUCCESS', expenseTypeText: '渠道推广',
    reason: '抖音渠道短视频投放费用', receiverAccount: null,
    occurredAt: daysAgo(4, '14:05:00'),
  },
  {
    id: 11, bizType: 'REFUND',
    channelCode: 'DOUYIN', channelName: '抖音', amount: 300,
    counterpartyType: 'CUSTOMER', counterpartyName: '客户-张先生',
    clubId: 100020, playerId: 100228,
    orderNo: 'WL202612020066', thirdOrderNo: 'DY202612020066',
    status: 'SUCCESS', expenseTypeText: null,
    reason: '接单前取消，全额退回', receiverAccount: null,
    occurredAt: daysAgo(4, '09:50:00'),
  },
  {
    id: 12, bizType: 'WITHDRAWAL',
    channelCode: 'WECOM', channelName: '企微', amount: 3000,
    counterpartyType: 'PLAYER', counterpartyName: 'pc/小福',
    clubId: 100020, playerId: 100228, orderNo: null, thirdOrderNo: null,
    status: 'PROCESSING', expenseTypeText: null,
    reason: '打手余额提现，等待审核打款', receiverAccount: '187****2844',
    occurredAt: daysAgo(5, '17:35:00'),
  },
  {
    id: 13, bizType: 'EXPENSE',
    channelCode: 'WECOM', channelName: '企微', amount: 200,
    counterpartyType: 'PLATFORM', counterpartyName: '云服务商',
    clubId: null, playerId: null, orderNo: null, thirdOrderNo: null,
    status: 'SUCCESS', expenseTypeText: '软件订阅',
    reason: '后台软件订阅与服务器续费', receiverAccount: null,
    occurredAt: daysAgo(5, '10:20:00'),
  },
  {
    id: 14, bizType: 'REFUND',
    channelCode: 'WECOM', channelName: '企微', amount: 300,
    counterpartyType: 'CUSTOMER', counterpartyName: '客户-刘先生',
    clubId: 100021, playerId: 100231,
    orderNo: 'WL202612010088', thirdOrderNo: null,
    status: 'SUCCESS', expenseTypeText: null,
    reason: '客户重复支付，退回多付金额', receiverAccount: null,
    occurredAt: daysAgo(5, '11:20:00'),
  },
  {
    id: 15, bizType: 'REFUND',
    channelCode: 'XIAOHONGSHU', channelName: '小红书', amount: 240,
    counterpartyType: 'CUSTOMER', counterpartyName: '客户-陈女士',
    clubId: 100022, playerId: 100245,
    orderNo: 'WL202612010042', thirdOrderNo: 'XHS202612010042',
    status: 'SUCCESS', expenseTypeText: null,
    reason: '订单提前结束，按未完成比例退款', receiverAccount: null,
    occurredAt: daysAgo(5, '09:05:00'),
  },
  {
    id: 16, bizType: 'WITHDRAWAL',
    channelCode: 'WECOM', channelName: '企微', amount: 8000,
    counterpartyType: 'CLUB', counterpartyName: 'pc/星耀电竞',
    clubId: 100021, playerId: null, orderNo: null, thirdOrderNo: null,
    status: 'SUCCESS', expenseTypeText: null,
    reason: '俱乐部月度分成提现', receiverAccount: '136****7719',
    occurredAt: daysAgo(6, '16:50:00'),
  },
  {
    id: 17, bizType: 'REFUND',
    channelCode: 'WECHAT', channelName: '微信', amount: 300,
    counterpartyType: 'CUSTOMER', counterpartyName: '客户-赵先生',
    clubId: 100021, playerId: 100231,
    orderNo: 'WL202612010015', thirdOrderNo: null,
    status: 'SUCCESS', expenseTypeText: null,
    reason: '客户申请退款，未开始接单', receiverAccount: null,
    occurredAt: daysAgo(6, '15:04:00'),
  },
  {
    id: 18, bizType: 'REFUND',
    channelCode: 'DOUYIN', channelName: '抖音', amount: 300,
    counterpartyType: 'CUSTOMER', counterpartyName: '客户-孙先生',
    clubId: 100020, playerId: 100228,
    orderNo: 'WL202612010009', thirdOrderNo: 'DY202612010009',
    status: 'SUCCESS', expenseTypeText: null,
    reason: '接单超时，平台介入退款', receiverAccount: null,
    occurredAt: daysAgo(6, '13:22:00'),
  },
  {
    id: 19, bizType: 'WITHDRAWAL',
    channelCode: 'ALIPAY', channelName: '支付宝', amount: 1200,
    counterpartyType: 'PLAYER', counterpartyName: 'pc/老K',
    clubId: 100022, playerId: 100245, orderNo: null, thirdOrderNo: null,
    status: 'SUCCESS', expenseTypeText: null,
    reason: '打手余额提现', receiverAccount: '150****4306',
    occurredAt: daysAgo(6, '11:10:00'),
  },
  {
    id: 20, bizType: 'WITHDRAWAL',
    channelCode: 'WECHAT', channelName: '微信', amount: 6000,
    counterpartyType: 'CLUB', counterpartyName: 'pc/夜航电竞',
    clubId: 100022, playerId: null, orderNo: null, thirdOrderNo: null,
    status: 'SUCCESS', expenseTypeText: null,
    reason: '俱乐部月度分成提现', receiverAccount: '139****6620',
    occurredAt: daysAgo(6, '10:05:00'),
  },
  {
    id: 21, bizType: 'WITHDRAWAL',
    channelCode: 'XIAOHONGSHU', channelName: '小红书', amount: 4000,
    counterpartyType: 'CLUB', counterpartyName: 'pc/星耀电竞',
    clubId: 100021, playerId: null, orderNo: null, thirdOrderNo: null,
    status: 'SUCCESS', expenseTypeText: null,
    reason: '俱乐部月度分成提现', receiverAccount: '136****7719',
    occurredAt: daysAgo(6, '18:40:00'),
  },
  {
    id: 22, bizType: 'WITHDRAWAL',
    channelCode: 'XIAOHONGSHU', channelName: '小红书', amount: 800,
    counterpartyType: 'PLAYER', counterpartyName: 'pc/小福',
    clubId: 100020, playerId: 100228, orderNo: null, thirdOrderNo: null,
    status: 'PROCESSING', expenseTypeText: null,
    reason: '打手余额提现，等待审核打款', receiverAccount: '187****2844',
    occurredAt: daysAgo(6, '20:15:00'),
  },
  {
    id: 23, bizType: 'REFUND',
    channelCode: 'XIAOHONGSHU', channelName: '小红书', amount: 240,
    counterpartyType: 'CUSTOMER', counterpartyName: '客户-周先生',
    clubId: 100022, playerId: 100245,
    orderNo: 'WL202611300201', thirdOrderNo: 'XHS202611300201',
    status: 'SUCCESS', expenseTypeText: null,
    reason: '客户申请退款，未开始接单', receiverAccount: null,
    occurredAt: daysAgo(6, '21:30:00'),
  },
  {
    id: 24, bizType: 'REFUND',
    channelCode: 'WECOM', channelName: '企微', amount: 300,
    counterpartyType: 'CUSTOMER', counterpartyName: '客户-吴先生',
    clubId: 100021, playerId: 100231,
    orderNo: 'WL202611300188', thirdOrderNo: null,
    status: 'SUCCESS', expenseTypeText: null,
    reason: '订单信息填错，协商退款', receiverAccount: null,
    occurredAt: daysAgo(6, '22:10:00'),
  },
];
