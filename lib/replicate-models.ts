/**
 * 须带 **version 哈希**（`owner/name:version`），否则 SDK 会调
 * `POST /v1/models/{owner}/{name}/predictions`，易返回 404；带 version 时走 `/v1/predictions`。
 * 各模型在 Replicate 页面 → **Versions** 可复制 id。
 *
 * @see https://replicate.com/851-labs/background-remover/versions
 */
export const REPLICATE_BG_REMOVER =
  "851-labs/background-remover:a029dff38972b5fda4ec5d75d7d1cd25aeff621d2cf4946a41055d7db66b80bc" as const;

/**
 * 若 `bria/eraser` 也 404，到 https://replicate.com/bria/eraser/versions 取最新 id，写成
 * `bria/eraser:版本64位十六进制`
 */
export const REPLICATE_BRIA_REF = "bria/eraser" as const;
