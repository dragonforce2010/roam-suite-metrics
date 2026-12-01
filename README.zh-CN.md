# Roam Suite: Metrics

**用普通 Roam 块记录数字和习惯，并按周或按月查看图表——为 [Roam Research](https://roamresearch.com) 移植自两个受欢迎的 Logseq 插件。**

![Metrics：一周专注时间对比每日目标](docs/media/hero.webp)

**▶ 在 YouTube 观看 2 分 40 秒演示视频**（本扩展从 1:42 开始）：[https://youtu.be/ux15_PK0hUc?t=102](https://youtu.be/ux15_PK0hUc?t=102)

[![Roam Suite 演示视频](docs/media/video-thumbnail.webp)](https://youtu.be/ux15_PK0hUc?t=102)

[English](README.md)

## 亮点

- **数据始终可读。** 一条记录就是一个带 `metric::`、`value::`、`unit::`、`date::` 属性的普通块；习惯就是普通的 TODO。没有隐藏存储。
- **目标计算正确。** 每个指标可选求和、平均或最新值；每日目标按周/月天数放大。
- **诚实的图表。** 缺失的日子显示为“—”，不会当成 0；真正的 0 仍是 0。单位不一致或无效的值会被标出并链接到源块，不会被悄悄换算。
- **习惯与 Tasks 共用。** 习惯日就是带 `habit::` 的 TODO/DONE 块，在任务清单和日程中同样可见（Tasks 扩展可选）。
- **中英文界面。**

## 安装

1. 在 Roam 左侧栏打开 **Roam Depot**。
2. 搜索 **Roam Suite: Metrics**，点击 **Install**。
3. 按 `Cmd/Ctrl + P`，运行 **[Roam Suite] Metrics and habit review**（指标与习惯回顾）。

## 使用

### 定义指标并回顾

![定义指标并查看一周](docs/media/define.gif)

1. 打开 **指标与习惯回顾**。
2. 展开“定义指标、单位和每日目标”，填写 **名称**（如 `Focus`），选 **数值指标**、**单位**（`min`、`km` 等）、**每日目标** 和 **汇总方式**（求和 / 平均 / 最新），点 **保存定义**。
3. 在顶部选择指标，选择 **周趋势** 或 **月趋势**，用 **上一段 / 下一段** 或日期框切换。
4. 图表显示每天与目标线的对比；表格列出每天的数值和来源块（点数字打开）。

默认自带两个定义：*Reading（min）* 和 *Walk（习惯）*。

### 记录数值

在 **实际值** 输入数字，选择日期和目标页面，点 **记录实际值**。也可以在任意位置手写：

```text
metric:: Focus
value:: 95
unit:: min
date:: [[December 1st, 2026]]
```

从其他工具导入时加上 `source-id:: <id>`，同一 id 重复导入只计一次。

### 习惯

![按月查看习惯完成率](docs/media/habit.gif)

选择一个习惯（如 *Walk · Habit*），图表显示计划日的完成率；没有计划任务的日子留空。**添加当天习惯任务** 会创建：

```text
{{[[TODO]]}} Walk #habit-tracker
habit:: Walk
scheduled:: [[December 1st, 2026]]
```

完成后勾选即可（在这里、在 Tasks 扩展里或在页面里都行）。

## 写入了什么

只有 **记录实际值**（新建一个块）和勾选习惯会写入。指标定义保存在扩展自己的设置里。

## 致谢

代码为原创，行为参考以下 Logseq 插件：

- [logseq-metrics](https://github.com/dangermccann/logseq-metrics)，作者 dangermccann
- [logseq-trackhabits2-plugin](https://github.com/benjypng/logseq-trackhabits2-plugin)，作者 benjypng

**Roam Suite** 系列：[Navigation](https://github.com/dragonforce2010/roam-suite-navigation) · [Knowledge](https://github.com/dragonforce2010/roam-suite-knowledge) · [Tasks](https://github.com/dragonforce2010/roam-suite-tasks) · [Metrics](https://github.com/dragonforce2010/roam-suite-metrics) · [Graph Health](https://github.com/dragonforce2010/roam-suite-graph-health) · [Audio](https://github.com/dragonforce2010/roam-suite-audio)

## 从源码构建

Roam Depot 会运行仓库根目录的 `build.sh`，从 `source/` 构建 `extension.js`（未压缩）。本地复现：

```bash
./build.sh
shasum -a 256 extension.js   # 与 build.json 中的 sha256 一致
```
