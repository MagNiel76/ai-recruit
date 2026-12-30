declare module "mammoth" {
  export interface MammothMessage {
    type?: string;
    message?: string;
    [key: string]: unknown;
  }

  export interface ExtractRawTextResult {
    value: string;
    messages: MammothMessage[];
  }

  export function extractRawText(input: {
    buffer: Buffer;
  }): Promise<ExtractRawTextResult>;

  const mammoth: {
    extractRawText: typeof extractRawText;
  };

  export default mammoth;
}
