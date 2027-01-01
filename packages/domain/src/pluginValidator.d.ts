/**
 * Validate a dynamic page schema with Ajv + semantic plugin checks.
 * Used by Playground live diagnostics and tests (not bundled into DynamicPage).
 */
export function validatePluginSchema(raw: any):
  | {
      valid: boolean;
      errors: {
        path: string;
        message: string;
      }[];
      warnings: any[];
    }
  | {
      valid: boolean;
      errors: {
        path: string;
        message: any;
      }[];
      warnings: {
        path: any;
        message: string;
      }[];
    };
export const PLUGIN_PAGE_JSON_SCHEMA: {
  $schema: string;
  $id: string;
  $comment: string;
  title: string;
  description: string;
  oneOf: (
    | {
        type: string;
        items: {
          $ref: string;
        };
        $ref?: undefined;
      }
    | {
        $ref: string;
        type?: undefined;
        items?: undefined;
      }
  )[];
  definitions: {
    node: {
      oneOf: (
        | {
            type: string;
            $ref?: undefined;
          }
        | {
            $ref: string;
            type?: undefined;
          }
      )[];
    };
    pageEnvelope: {
      type: string;
      description: "Optional top-level wrapper for a plugin page. Legacy schemas may return a root component object or an array of component nodes directly.";
      anyOf: (
        | {
            type: string;
            required: string[];
            properties: {
              body: {};
              layout?: undefined;
            };
          }
        | {
            type: string;
            required: string[];
            properties: {
              layout: {};
              body?: undefined;
            };
          }
      )[];
      properties: {
        title: {
          type: string;
          description: string;
        };
        description: {
          type: string;
          description: string;
        };
        refreshInterval: {
          type: string;
          minimum: number;
          description: string;
        };
        websocketSubscriptions: {
          type: string;
          items: {
            type: string;
          };
          description: string;
        };
        initialValues: {
          type: string;
          description: string;
        };
        body: {
          description: string;
          oneOf: (
            | {
                type: string;
                items: {
                  $ref: string;
                };
                $ref?: undefined;
              }
            | {
                $ref: string;
                type?: undefined;
                items?: undefined;
              }
          )[];
        };
        layout: {
          description: string;
          oneOf: (
            | {
                type: string;
                items: {
                  $ref: string;
                };
                $ref?: undefined;
              }
            | {
                $ref: string;
                type?: undefined;
                items?: undefined;
              }
          )[];
        };
      };
      additionalProperties: boolean;
    };
    rule: {
      type: string;
      description: string;
      minProperties: number;
      additionalProperties: boolean;
      anyOf: (
        | {
            type: string;
            required: string[];
            properties: {
              field: {};
              all?: undefined;
              any?: undefined;
              not?: undefined;
            };
          }
        | {
            type: string;
            required: string[];
            properties: {
              all: {};
              field?: undefined;
              any?: undefined;
              not?: undefined;
            };
          }
        | {
            type: string;
            required: string[];
            properties: {
              any: {};
              field?: undefined;
              all?: undefined;
              not?: undefined;
            };
          }
        | {
            type: string;
            required: string[];
            properties: {
              not: {};
              field?: undefined;
              all?: undefined;
              any?: undefined;
            };
          }
      )[];
      properties: {
        all: {
          type: string;
          items: {
            $ref: string;
          };
        };
        any: {
          type: string;
          items: {
            $ref: string;
          };
        };
        not: {
          $ref: string;
        };
        field: {
          type: string;
          minLength: number;
        };
        equals: {};
        notEquals: {};
        in: {
          type: string;
        };
        notIn: {
          type: string;
        };
        gt: {
          type: string;
        };
        gte: {
          type: string;
        };
        lt: {
          type: string;
        };
        lte: {
          type: string;
        };
        contains: {};
        isEmpty: {
          type: string;
        };
      };
    };
    action: {
      type: string;
      required: string[];
      additionalProperties: boolean;
      properties: {
        type: {
          type: string;
          enum: string[];
        };
        endpoint: {
          type: string;
          minLength: number;
        };
        method: {
          anyOf: (
            | {
                type: string;
                enum: string[];
                pattern?: undefined;
              }
            | {
                type: string;
                pattern: string;
                enum?: undefined;
              }
          )[];
        };
        payload: {
          type: string;
        };
        includeFormState: {
          type: string;
        };
        skipValidation: {
          type: string;
        };
        refresh: {
          type: string;
        };
        resetForm: {
          type: string;
        };
        closeModal: {
          type: string;
        };
        confirm: {
          oneOf: (
            | {
                type: string;
                additionalProperties?: undefined;
                properties?: undefined;
              }
            | {
                type: string;
                additionalProperties: boolean;
                properties: {
                  title: {
                    type: string;
                  };
                  message: {
                    type: string;
                  };
                  confirmLabel: {
                    type: string;
                  };
                  cancelLabel: {
                    type: string;
                  };
                  variant: {
                    type: string;
                    enum: string[];
                  };
                };
              }
          )[];
        };
        filename: {
          type: string;
        };
        url: {
          type: string;
        };
        params: {
          type: string;
        };
        replaceParams: {
          type: string;
        };
        dynamicParam: {
          type: string;
        };
        route: {
          type: string;
        };
        modalId: {
          type: string;
          minLength: number;
        };
        text: {
          type: string;
        };
        content: {
          type: string;
        };
        message: {
          type: string;
          minLength: number;
        };
        variant: {
          type: string;
          enum: string[];
        };
        field: {
          type: string;
          minLength: number;
        };
        value: {};
        fields: {
          type: string;
        };
      };
      allOf: (
        | {
            if: {
              type: string;
              properties: {
                type: {
                  enum: string[];
                  const?: undefined;
                };
              };
              required: string[];
            };
            then: {
              type: string;
              required: string[];
              properties: {
                endpoint: {};
                modalId?: undefined;
                message?: undefined;
              };
              anyOf?: undefined;
            };
          }
        | {
            if: {
              type: string;
              properties: {
                type: {
                  const: string;
                  enum?: undefined;
                };
              };
              required: string[];
            };
            then: {
              type: string;
              required: string[];
              properties: {
                modalId: {};
                endpoint?: undefined;
                message?: undefined;
              };
              anyOf?: undefined;
            };
          }
        | {
            if: {
              type: string;
              properties: {
                type: {
                  const: string;
                  enum?: undefined;
                };
              };
              required: string[];
            };
            then: {
              type: string;
              required: string[];
              properties: {
                message: {};
                endpoint?: undefined;
                modalId?: undefined;
              };
              anyOf?: undefined;
            };
          }
        | {
            if: {
              type: string;
              properties: {
                type: {
                  const: string;
                  enum?: undefined;
                };
              };
              required: string[];
            };
            then: {
              type: string;
              anyOf: (
                | {
                    type: string;
                    required: string[];
                    properties: {
                      field: {};
                      fields?: undefined;
                    };
                  }
                | {
                    type: string;
                    required: string[];
                    properties: {
                      fields: {};
                      field?: undefined;
                    };
                  }
              )[];
              required?: undefined;
              properties?: undefined;
            };
          }
      )[];
    };
    componentVariants: {
      allOf: {
        if: {
          type: string;
          properties: {
            type: {
              const: string;
            };
          };
          required: string[];
        };
        then: {
          required?: string[] | undefined;
          type: string;
          properties: {
            children?:
              | {
                  type: string;
                }
              | undefined;
            props: {
              type: string;
              properties: {
                disabledIf?:
                  | {
                      $ref: string;
                    }
                  | undefined;
                visibleIf: {
                  $ref: string;
                };
              };
            };
          };
        };
      }[];
    };
    componentNode: {
      type: string;
      required: string[];
      additionalProperties: boolean;
      properties: {
        type: {
          type: string;
          enum: string[];
        };
        props: {
          type: string;
        };
        children: {
          oneOf: (
            | {
                type: string;
                items: {
                  $ref: string;
                };
                $ref?: undefined;
              }
            | {
                $ref: string;
                type?: undefined;
                items?: undefined;
              }
          )[];
        };
      };
      allOf: {
        $ref: string;
      }[];
    };
    rootComponentNode: {
      type: string;
      required: string[];
      additionalProperties: boolean;
      properties: {
        type: {
          type: string;
          enum: string[];
        };
        props: {
          type: string;
        };
        children: {
          oneOf: (
            | {
                type: string;
                items: {
                  $ref: string;
                };
                $ref?: undefined;
              }
            | {
                $ref: string;
                type?: undefined;
                items?: undefined;
              }
          )[];
        };
        title: {
          type: string;
        };
        description: {
          type: string;
        };
        refreshInterval: {
          type: string;
          minimum: number;
        };
        websocketSubscriptions: {
          type: string;
          items: {
            type: string;
          };
        };
        initialValues: {
          type: string;
        };
      };
      allOf: {
        $ref: string;
      }[];
    };
  };
};
