import type {
  IDataObject,
  IExecuteFunctions,
  IHttpRequestMethods,
  IHttpRequestOptions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';

import {
  filterArray,
  getNestedValue,
  parseJsonBody,
  pickFields,
  renameKeys,
  resolveUrl,
  toItems,
  type FilterOperator,
} from './transform';

/**
 * HttpTransform Node
 * Performs an HTTP request and transforms the response in the same step:
 * extract a field, filter an array, rename keys or pick fields — then optionally
 * split an array result into separate n8n items.
 */
export class HttpTransform implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'HTTP Transform',
    name: 'httpTransform',
    icon: 'file:httpTransform.svg',
    group: ['transform'],
    version: 1,
    subtitle: '={{$parameter["method"] + " " + $parameter["url"]}}',
    description: 'Make an HTTP request and transform the response in one step.',
    defaults: { name: 'HTTP Transform' },
    inputs: ['main'],
    outputs: ['main'],
    credentials: [
      {
        name: 'httpTransformApi',
        required: true,
        displayOptions: { show: { useCredentials: [true] } },
      },
    ],
    properties: [
      // --- Request ---
      {
        displayName: 'Method',
        name: 'method',
        type: 'options',
        options: [
          { name: 'DELETE', value: 'DELETE' },
          { name: 'GET', value: 'GET' },
          { name: 'PATCH', value: 'PATCH' },
          { name: 'POST', value: 'POST' },
          { name: 'PUT', value: 'PUT' },
        ],
        default: 'GET',
      },
      {
        displayName: 'URL',
        name: 'url',
        type: 'string',
        default: '',
        required: true,
        placeholder: 'https://api.example.com/endpoint',
        description: 'Full URL, or a path when a Base URL is set in the credentials',
      },
      {
        displayName: 'Use Credentials',
        name: 'useCredentials',
        type: 'boolean',
        default: false,
        description: 'Whether to use the base URL and auth header stored in the credential',
      },
      {
        displayName: 'Query Parameters',
        name: 'query',
        type: 'fixedCollection',
        typeOptions: { multipleValues: true },
        default: {},
        placeholder: 'Add Parameter',
        options: [
          {
            name: 'parameter',
            displayName: 'Parameter',
            values: [
              { displayName: 'Name', name: 'name', type: 'string', default: '' },
              { displayName: 'Value', name: 'value', type: 'string', default: '' },
            ],
          },
        ],
      },
      {
        displayName: 'Request Headers',
        name: 'headers',
        type: 'fixedCollection',
        typeOptions: { multipleValues: true },
        default: {},
        placeholder: 'Add Header',
        options: [
          {
            name: 'header',
            displayName: 'Header',
            values: [
              { displayName: 'Name', name: 'name', type: 'string', default: '' },
              { displayName: 'Value', name: 'value', type: 'string', default: '' },
            ],
          },
        ],
      },
      {
        displayName: 'Request Body (JSON)',
        name: 'body',
        type: 'json',
        default: '{}',
        displayOptions: { show: { method: ['POST', 'PUT', 'PATCH', 'DELETE'] } },
      },
      {
        displayName: 'Timeout (Ms)',
        name: 'timeout',
        type: 'number',
        typeOptions: { minValue: 1 },
        default: 10000,
      },
      // --- Transform ---
      {
        displayName: 'Transform Mode',
        name: 'transformMode',
        type: 'options',
        options: [
          { name: 'None — Pass Raw Response', value: 'none' },
          { name: 'Extract Field (Dot Notation)', value: 'extract' },
          { name: 'Filter Array by Field', value: 'filter' },
          { name: 'Rename Keys', value: 'rename' },
          { name: 'Pick Fields', value: 'pick' },
        ],
        default: 'none',
      },
      {
        displayName: 'Field Path',
        name: 'fieldPath',
        type: 'string',
        default: '',
        placeholder: 'data.items',
        description: 'Dot-notation path into the response, e.g. "data.results" or "items[0].id". Leave empty for the whole response.',
        displayOptions: { show: { transformMode: ['extract', 'filter', 'rename', 'pick'] } },
      },
      {
        displayName: 'Filter: Field',
        name: 'filterField',
        type: 'string',
        default: '',
        placeholder: 'status',
        displayOptions: { show: { transformMode: ['filter'] } },
      },
      {
        displayName: 'Filter: Operator',
        name: 'filterOperator',
        type: 'options',
        options: [
          { name: 'Contains', value: 'contains' },
          { name: 'Equals', value: 'equals' },
          { name: 'Exists', value: 'exists' },
          { name: 'Greater Than', value: 'greaterThan' },
          { name: 'Less Than', value: 'lessThan' },
          { name: 'Not Equals', value: 'notEquals' },
        ],
        default: 'equals',
        displayOptions: { show: { transformMode: ['filter'] } },
      },
      {
        displayName: 'Filter: Value',
        name: 'filterValue',
        type: 'string',
        default: '',
        placeholder: 'active',
        displayOptions: { show: { transformMode: ['filter'], filterOperator: ['equals', 'notEquals', 'contains', 'greaterThan', 'lessThan'] } },
      },
      {
        displayName: 'Key Mappings',
        name: 'keyMappings',
        type: 'fixedCollection',
        typeOptions: { multipleValues: true },
        default: {},
        placeholder: 'Add Mapping',
        displayOptions: { show: { transformMode: ['rename'] } },
        options: [
          {
            name: 'mapping',
            displayName: 'Mapping',
            values: [
              { displayName: 'From', name: 'from', type: 'string', default: '' },
              { displayName: 'To', name: 'to', type: 'string', default: '' },
            ],
          },
        ],
      },
      {
        displayName: 'Fields to Keep',
        name: 'pickFields',
        type: 'string',
        default: '',
        placeholder: 'id, name, address.city as city',
        description: 'Comma-separated list of (dot) paths; use "path as alias" to rename',
        displayOptions: { show: { transformMode: ['pick'] } },
      },
      {
        displayName: 'Split Array Into Items',
        name: 'splitItems',
        type: 'boolean',
        default: false,
        description: 'Whether to output one n8n item per array element instead of one item containing the array',
      },
      {
        displayName: 'Output Field Name',
        name: 'outputField',
        type: 'string',
        default: 'result',
        description: 'Key name for the transformed value in the output item',
      },
    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const returnData: INodeExecutionData[] = [];

    for (let i = 0; i < items.length; i++) {
      try {
        const method = this.getNodeParameter('method', i) as IHttpRequestMethods;
        let url = this.getNodeParameter('url', i) as string;
        const timeout = this.getNodeParameter('timeout', i, 10000) as number;
        const useCredentials = this.getNodeParameter('useCredentials', i, false) as boolean;

        const headersRaw = (this.getNodeParameter('headers', i, {}) as { header?: Array<{ name: string; value: string }> }).header ?? [];
        const queryRaw = (this.getNodeParameter('query', i, {}) as { parameter?: Array<{ name: string; value: string }> }).parameter ?? [];

        const headers: IDataObject = { Accept: 'application/json' };
        for (const h of headersRaw) if (h.name) headers[h.name] = h.value;
        const qs: IDataObject = {};
        for (const p of queryRaw) if (p.name) qs[p.name] = p.value;

        if (useCredentials) {
          const creds = await this.getCredentials('httpTransformApi');
          url = resolveUrl(url, (creds.baseUrl as string) || undefined);
          const headerName = ((creds.authHeaderName as string) || 'Authorization').trim();
          const headerValue = (creds.authHeaderValue as string) || '';
          if (headerValue) headers[headerName] = headerValue;
        }

        if (!/^https?:\/\//i.test(url)) {
          throw new NodeOperationError(
            this.getNode(),
            `URL "${url}" is not absolute. Use a full URL or enable credentials with a Base URL.`,
            { itemIndex: i },
          );
        }

        let body: unknown;
        if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
          try {
            body = parseJsonBody(this.getNodeParameter('body', i, '{}'));
          } catch {
            throw new NodeOperationError(this.getNode(), 'Request Body is not valid JSON.', { itemIndex: i });
          }
          if (body !== undefined) headers['Content-Type'] = 'application/json';
        }

        const options: IHttpRequestOptions = {
          method,
          url,
          headers,
          qs,
          body: body as IDataObject | undefined,
          json: true,
          timeout,
        };

        let response: unknown;
        try {
          response = await this.helpers.httpRequest(options);
        } catch (error) {
          throw new NodeApiError(this.getNode(), error as never, { itemIndex: i });
        }

        // ---- Transform ----
        const transformMode = this.getNodeParameter('transformMode', i) as string;
        const outputField = (this.getNodeParameter('outputField', i, 'result') as string) || 'result';
        const splitItems = this.getNodeParameter('splitItems', i, false) as boolean;
        const path = transformMode === 'none' ? '' : (this.getNodeParameter('fieldPath', i, '') as string);
        const source = getNestedValue(response, path);

        let transformed: unknown = source;
        if (transformMode === 'extract' && source === undefined) {
          throw new NodeOperationError(this.getNode(), `Path "${path}" was not found in the response.`, { itemIndex: i });
        } else if (transformMode === 'filter') {
          if (!Array.isArray(source)) {
            throw new NodeOperationError(this.getNode(), `Path "${path || '(root)'}" did not resolve to an array.`, { itemIndex: i });
          }
          transformed = filterArray(
            source,
            this.getNodeParameter('filterField', i) as string,
            this.getNodeParameter('filterOperator', i, 'equals') as FilterOperator,
            this.getNodeParameter('filterValue', i, '') as string,
          );
        } else if (transformMode === 'rename') {
          const mappings = (this.getNodeParameter('keyMappings', i, {}) as { mapping?: Array<{ from: string; to: string }> }).mapping ?? [];
          transformed = renameKeys(source, mappings);
        } else if (transformMode === 'pick') {
          const fields = (this.getNodeParameter('pickFields', i, '') as string).split(',');
          transformed = pickFields(source, fields);
        }

        for (const json of toItems(transformed, outputField, splitItems)) {
          returnData.push({ json: json as IDataObject, pairedItem: { item: i } });
        }
      } catch (error) {
        if (this.continueOnFail()) {
          returnData.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
          continue;
        }
        throw error;
      }
    }

    return [returnData];
  }
}
