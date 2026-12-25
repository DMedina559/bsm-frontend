# BSM Dynamic Plugin UI Component Reference

> Auto-generated from `frontend/src/features/plugins/componentCatalog.js` (`npm run plugin-ui:generate`). Do not edit manually.

- **Schema Version:** `2.0.0`
- **Components:** 39
- **Actions:** 10
- **Icons:** 44
- **Machine-readable artifacts:** [`component-registry.json`](./component-registry.json) · [`page-schema.json`](./page-schema.json)

## Contents

- [Page Envelope](#page-envelope)
- [Conditional Rules (`visibleIf` / `disabledIf`)](#conditional-rules)
- [Actions & Action Chaining](#actions--action-chaining)
- [Layout Components](#layout-components)
- [Inputs Components](#inputs-components)
- [Display Components](#display-components)
- [Actions Components](#actions-components)
- [Available Icons](#available-icons)

## Page Envelope

Optional top-level wrapper for a plugin page. Legacy schemas may return a root component object or an array of component nodes directly.

| Property | Type | Required | Description |
| --- | --- | --- | --- |
| `title` | `string` | No | Optional page heading rendered above the plugin body. |
| `description` | `string` | No | Optional subtitle rendered beneath the page heading. |
| `refreshInterval` | `number` | No | Auto-refresh interval in seconds (values >= 1000 are treated as milliseconds; clamped to >= 1000 ms). |
| `websocketSubscriptions` | `string[]` | No | WebSocket topics to subscribe to on mount. Supports {server} placeholder. |
| `initialValues` | `object` | No | Initial formState key/value pairs seeded before user interaction. |
| `body` | `node \| node[]` | Yes | Root component node or array of component nodes to render. |
| `layout` | `node \| node[]` | No | Legacy alias for body. |

## Conditional Rules

Any component node supports `props.visibleIf` and `props.disabledIf` evaluated against `formState`.

| Operator | Type | Description |
| --- | --- | --- |
| `all` | `Rule[]` | Logical AND: every nested rule must evaluate to true. |
| `any` | `Rule[]` | Logical OR: at least one nested rule must evaluate to true. |
| `not` | `Rule` | Logical NOT: negates the nested rule result. |
| `field` | `string` | Form field key (matching id or name). When used alone, checks truthiness. |
| `equals` | `any` | Strict equality (===) against the field value. |
| `notEquals` | `any` | Strict inequality (!==) against the field value. |
| `in` | `any[]` | True when the field value is included in the array. |
| `notIn` | `any[]` | True when the field value is not included in the array. |
| `gt` | `number` | Numeric greater-than comparison. |
| `gte` | `number` | Numeric greater-than-or-equal comparison. |
| `lt` | `number` | Numeric less-than comparison. |
| `lte` | `number` | Numeric less-than-or-equal comparison. |
| `contains` | `string \| any` | Substring check for strings or membership check for arrays. |
| `isEmpty` | `boolean` | Checks whether a value is null, undefined, empty string, or empty array. |

## Actions & Action Chaining

Action props (`onClickAction`, `onChangeAction`, `onReorderAction`, `onTabChangeAction`) accept either a single action object or an array of actions executed sequentially. Execution stops if a confirmation dialog is cancelled, validation fails, or a request throws. Props marked with `*` are required.

### `api_call`

Invoke a same-origin backend API endpoint.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `endpoint` * | `string` | — | Safe same-origin path (e.g. /api/plugins/demo/save). |
| `method` | `GET` \| `POST` \| `PUT` \| `PATCH` \| `DELETE` | `"POST"` | HTTP method used for the request. |
| `payload` | `object` | — | Static payload merged with formState when submitted. |
| `includeFormState` | `boolean` | `false` | Merge current formState into the request body (auto-switches to FormData when Files are present). |
| `skipValidation` | `boolean` | `false` | Skip client-side field validation even when includeFormState is true. |
| `refresh` | `boolean` | `false` | Refetch the dynamic page definition after success. |
| `resetForm` | `boolean` | `false` | Reset formState back to initial defaults after success. |
| `closeModal` | `boolean` | `false` | Close any open plugin Modal after success. |
| `confirm` | `string \| object` | — | Prompt for user confirmation before executing ({ title, message, confirmLabel, cancelLabel, variant }). |

```json
{
  "type": "api_call",
  "method": "POST",
  "endpoint": "/api/plugins/demo/save",
  "includeFormState": true,
  "refresh": true
}
```

### `download_file`

Download a file from a same-origin backend endpoint.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `endpoint` * | `string` | — | Safe same-origin download endpoint. |
| `filename` | `string` | `"download"` | Suggested filename for the downloaded artifact. |
| `confirm` | `string \| object` | — | Prompt for user confirmation before executing ({ title, message, confirmLabel, cancelLabel, variant }). |

```json
{
  "type": "download_file",
  "endpoint": "/api/plugins/demo/export",
  "filename": "report.json"
}
```

### `navigate`

Update query params on the current plugin view, switch plugin URL, or route within the SPA.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `url` | `string` | — | Target same-origin plugin page schema endpoint. |
| `params` | `object` | — | Query parameters to merge (null, undefined, or empty string removes a parameter). |
| `replaceParams` | `boolean` | `false` | Discard existing query parameters (except url) before applying params. |
| `dynamicParam` | `string` | — | For onChangeAction / onTabChangeAction: query param name populated with the control's new value. |
| `route` | `string` | — | Internal SPA route (e.g. /monitor or /plugins) navigated via React Router. |
| `confirm` | `string \| object` | — | Prompt for user confirmation before executing ({ title, message, confirmLabel, cancelLabel, variant }). |

```json
{
  "type": "navigate",
  "params": {
    "tab": "logs"
  }
}
```

### `open_modal`

Open a Modal component defined on the page.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `modalId` * | `string` | — | Matches the target Modal's props.id. |
| `confirm` | `string \| object` | — | Prompt for user confirmation before executing ({ title, message, confirmLabel, cancelLabel, variant }). |

```json
{
  "type": "open_modal",
  "modalId": "detailsModal"
}
```

### `close_modal`

Close the currently open Modal.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `confirm` | `string \| object` | — | Prompt for user confirmation before executing ({ title, message, confirmLabel, cancelLabel, variant }). |

```json
{
  "type": "close_modal"
}
```

### `refresh`

Manually refetch the remote dynamic page definition.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `confirm` | `string \| object` | — | Prompt for user confirmation before executing ({ title, message, confirmLabel, cancelLabel, variant }). |

```json
{
  "type": "refresh"
}
```

### `copy`

Copy text to the user's clipboard and show a confirmation toast.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `text` | `string` | — | Text to copy (also accepts content). |
| `content` | `string` | — | Alias for text. |
| `message` | `string` | `"Copied to clipboard"` | Success toast message. |
| `confirm` | `string \| object` | — | Prompt for user confirmation before executing ({ title, message, confirmLabel, cancelLabel, variant }). |

```json
{
  "type": "copy",
  "text": "bsm plugin reload demo",
  "message": "Command copied"
}
```

### `reset_form`

Reset formState and validation errors back to initial defaults.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `confirm` | `string \| object` | — | Prompt for user confirmation before executing ({ title, message, confirmLabel, cancelLabel, variant }). |

```json
{
  "type": "reset_form"
}
```

### `set_field`

Update one or more fields in formState without an API call.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `field` | `string` | — | Single field key to update. |
| `value` | `any` | — | New value for field. |
| `fields` | `object` | — | Batch map of { fieldKey: value } updates. |
| `confirm` | `string \| object` | — | Prompt for user confirmation before executing ({ title, message, confirmLabel, cancelLabel, variant }). |

```json
{
  "type": "set_field",
  "field": "mode",
  "value": "balanced"
}
```

### `toast`

Display a notification toast to the user.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `message` * | `string` | — | Notification text to show. |
| `variant` | `info` \| `success` \| `warning` \| `error` | `"info"` | Toast severity style. |
| `confirm` | `string \| object` | — | Prompt for user confirmation before executing ({ title, message, confirmLabel, cancelLabel, variant }). |

```json
{
  "type": "toast",
  "message": "Preset loaded",
  "variant": "success"
}
```

## Layout Components

### `Container`

Standard container block that groups child components with consistent spacing.

_Accepts children_

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `id` | `string` | — | Optional identifier (used as tab id when inside Tabs). |
| `label` | `string` | — | Optional tab label when used as a direct child of Tabs. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Container",
  "children": [
    {
      "type": "Text",
      "props": {
        "content": "Section content"
      }
    }
  ]
}
```

### `Card`

Primary visual container for grouping related settings, metrics, or actions.

_Accepts children_

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `title` | `string` | — | Header title text. |
| `subtitle` | `string` | — | Secondary description below the title. |
| `icon` | `string` | — | Optional Lucide icon name displayed in the card header. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Card",
  "props": {
    "title": "Section Title",
    "subtitle": "Short description",
    "icon": "Settings"
  },
  "children": [
    {
      "type": "Text",
      "props": {
        "content": "Card body content goes here."
      }
    }
  ]
}
```

### `Row`

Lays out child components side-by-side and wraps cleanly on smaller viewports.

_Accepts children_

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `gap` | `string` | `"12px"` | CSS gap between children. |
| `align` | `string` | — | CSS align-items value (e.g. center, flex-start). |
| `justify` | `string` | — | CSS justify-content value (e.g. space-between). |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Row",
  "props": {
    "gap": "12px",
    "align": "center"
  },
  "children": [
    {
      "type": "Button",
      "props": {
        "label": "Primary",
        "variant": "primary",
        "onClickAction": {
          "type": "toast",
          "message": "Clicked Primary"
        }
      }
    },
    {
      "type": "Button",
      "props": {
        "label": "Secondary",
        "variant": "secondary",
        "onClickAction": {
          "type": "toast",
          "message": "Clicked Secondary"
        }
      }
    }
  ]
}
```

### `Column`

Arranges child components vertically with configurable spacing and flex growth.

_Accepts children_

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `gap` | `string` | `"12px"` | CSS gap between stacked children. |
| `flex` | `number \| string` | `1` | CSS flex value when placed inside a Row. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Column",
  "props": {
    "gap": "10px"
  },
  "children": [
    {
      "type": "Text",
      "props": {
        "content": "First item"
      }
    },
    {
      "type": "Text",
      "props": {
        "content": "Second item"
      }
    }
  ]
}
```

### `Grid`

Creates an equal-width multi-column or auto-fit responsive grid that collapses to 1 column on narrow screens.

_Accepts children_

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `columns` | `number` | — | Fixed column count on desktop. Omit for responsive auto-fit columns. |
| `minColumnWidth` | `string` | `"240px"` | Minimum column width when columns is omitted. |
| `gap` | `string` | `"16px"` | CSS grid gap. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Grid",
  "props": {
    "columns": 2,
    "gap": "12px"
  },
  "children": [
    {
      "type": "StatCard",
      "props": {
        "label": "Metric A",
        "value": "42",
        "icon": "Activity"
      }
    },
    {
      "type": "StatCard",
      "props": {
        "label": "Metric B",
        "value": "98%",
        "icon": "CheckCircle2"
      }
    }
  ]
}
```

### `Divider`

Visual divider between sections.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Divider"
}
```

### `Accordion`

Accessible expandable panel with aria-expanded and aria-controls wiring.

_Accepts children_

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `title` * | `string` | — | Button label that toggles the panel. |
| `defaultOpen` | `boolean` | `false` | Whether the section starts expanded. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Accordion",
  "props": {
    "title": "Advanced Options",
    "defaultOpen": false
  },
  "children": [
    {
      "type": "Text",
      "props": {
        "content": "Additional configuration details."
      }
    }
  ]
}
```

### `Modal`

Focus-trapped modal dialog controlled via open_modal and close_modal actions.

_Accepts children_

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `id` * | `string` | — | Unique identifier referenced by open_modal.modalId. |
| `title` | `string` | — | Dialog header title. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Modal",
  "props": {
    "id": "sampleModal",
    "title": "Modal Title"
  },
  "children": [
    {
      "type": "Text",
      "props": {
        "content": "Dialog body content."
      }
    },
    {
      "type": "Button",
      "props": {
        "label": "Close",
        "variant": "secondary",
        "onClickAction": {
          "type": "close_modal"
        }
      }
    }
  ]
}
```

### `Tabs`

Renders a WAI-ARIA tablist with roving tabindex, Arrow/Home/End keyboard navigation, and optional onTabChangeAction.

_Accepts children · Actions: `onTabChangeAction`_

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `activeTab` | `string` | — | Initially selected child tab id. |
| `ariaLabel` | `string` | `"Section tabs"` | Accessible label for the tablist. |
| `onTabChangeAction` | `Action \| Action[]` | — | Optional action triggered when the active tab changes (supports navigate.dynamicParam, set_field, or api_call). |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Tabs",
  "props": {
    "activeTab": "overview",
    "ariaLabel": "Plugin sections"
  },
  "children": [
    {
      "type": "Tab",
      "props": {
        "id": "overview",
        "label": "Overview"
      },
      "children": [
        {
          "type": "Text",
          "props": {
            "content": "Overview content."
          }
        }
      ]
    },
    {
      "type": "Tab",
      "props": {
        "id": "details",
        "label": "Details"
      },
      "children": [
        {
          "type": "Text",
          "props": {
            "content": "Details content."
          }
        }
      ]
    }
  ]
}
```

### `Tab`

Defines an individual tab pane inside a Tabs component using props.id and props.label.

_Accepts children_

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `id` * | `string` | — | Tab identifier matched against Tabs.activeTab. |
| `label` * | `string` | — | Visible tab button label. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Tab",
  "props": {
    "id": "tabOne",
    "label": "Tab One"
  },
  "children": [
    {
      "type": "Text",
      "props": {
        "content": "Tab panel content."
      }
    }
  ]
}
```

### `DraggableList`

Lazy-loaded sortable list supporting declarative JSON item templates ({{item.field}}), label/description/badge fields, and onReorderAction.

_Actions: `onReorderAction`_

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `items` * | `object[]` | — | Array of objects (each should have a unique id or uuid). |
| `labelField` | `string` | — | Item property rendered as primary label. |
| `descriptionField` | `string` | — | Optional item property rendered as secondary text. |
| `badgeField` | `string` | — | Optional item property rendered as a trailing badge. |
| `itemTemplate` | `ComponentNode` | — | Optional declarative component template supporting {{item.field}} and {{index}} interpolation. |
| `itemClassName` | `string` | — | Optional extra CSS class applied to each sortable item. |
| `disabled` | `boolean` | `false` | Disable reordering controls. |
| `showMoveButtons` | `boolean` | `true` | Show accessible Move Up / Move Down buttons. |
| `onReorderAction` | `Action \| Action[]` | — | Action dispatched with payload.items set to the reordered array. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "DraggableList",
  "props": {
    "items": [
      {
        "id": "first",
        "name": "First Pack",
        "role": "Behavior"
      },
      {
        "id": "second",
        "name": "Second Pack",
        "role": "Resource"
      }
    ],
    "labelField": "name",
    "badgeField": "role",
    "onReorderAction": {
      "type": "api_call",
      "method": "PUT",
      "endpoint": "/api/plugins/demo/order",
      "refresh": true
    }
  }
}
```

## Inputs Components

### `Input`

Bound to formState by props.id or props.name, with optional label, helpText, and client-side validation constraints.

_Form-bound (`id` / `name`) · Actions: `onChangeAction`_

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `id` | `string` | — | Unique formState key and HTML id. |
| `name` | `string` | — | Fallback formState key when id is omitted. |
| `label` | `string` | — | Visible field label. |
| `ariaLabel` | `string` | — | Accessible label when visible label is omitted. |
| `type` | `string` | `"text"` | HTML input type. |
| `value` | `string \| number` | — | Initial/fallback value (takes precedence over defaultValue). |
| `defaultValue` | `string \| number` | — | Initial seeded value. |
| `placeholder` | `string` | — | Placeholder hint text. |
| `helpText` | `string` | — | Helper caption below field. |
| `required` | `boolean` | `false` | Require a non-empty value before submission. |
| `minLength` | `number` | — | Minimum string length. |
| `maxLength` | `number` | — | Maximum string length. |
| `pattern` | `string` | — | Regular expression pattern validated before submission. |
| `patternMessage` | `string` | — | Custom validation error message when pattern fails. |
| `min` | `number` | — | Minimum numeric value. |
| `max` | `number` | — | Maximum numeric value. |
| `step` | `number` | — | Numeric step increment. |
| `autoComplete` | `string` | — | HTML autocomplete hint. |
| `readOnly` | `boolean` | `false` | Make input read-only. |
| `disabled` | `boolean` | `false` | Disable input interaction. |
| `onChangeAction` | `Action \| Action[]` | — | Optional action triggered on change. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Input",
  "props": {
    "id": "sampleInput",
    "label": "Server Label",
    "placeholder": "Enter a value…",
    "defaultValue": ""
  }
}
```

### `Textarea`

Resizable multi-line textarea bound to formState by id or name.

_Form-bound (`id` / `name`) · Actions: `onChangeAction`_

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `id` | `string` | — | Unique formState key and HTML id. |
| `name` | `string` | — | Fallback formState key. |
| `label` | `string` | — | Visible field label. |
| `ariaLabel` | `string` | — | Accessible label when visible label is omitted. |
| `value` | `string` | — | Initial/fallback value (takes precedence over defaultValue). |
| `defaultValue` | `string` | — | Initial text content. |
| `placeholder` | `string` | — | Placeholder hint text. |
| `rows` | `number` | `4` | Visible row count. |
| `helpText` | `string` | — | Helper caption. |
| `required` | `boolean` | `false` | Require a non-empty value. |
| `minLength` | `number` | — | Minimum string length. |
| `maxLength` | `number` | — | Maximum string length. |
| `pattern` | `string` | — | Regular expression pattern validated before submission. |
| `patternMessage` | `string` | — | Custom validation error message when pattern fails. |
| `readOnly` | `boolean` | `false` | Make textarea read-only. |
| `disabled` | `boolean` | `false` | Disable textarea interaction. |
| `onChangeAction` | `Action \| Action[]` | — | Optional action triggered on change. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Textarea",
  "props": {
    "id": "sampleNotes",
    "label": "Notes",
    "placeholder": "Enter multi-line notes…",
    "rows": 4
  }
}
```

### `Select`

Select input accepting either shorthand strings (['a', 'b']) or { label, value, disabled } option objects.

_Form-bound (`id` / `name`) · Actions: `onChangeAction`_

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `id` | `string` | — | Unique formState key and HTML id. |
| `name` | `string` | — | Fallback formState key. |
| `label` | `string` | — | Visible field label. |
| `ariaLabel` | `string` | — | Accessible label when visible label is omitted. |
| `options` * | `(string \| number \| { label, value, disabled? })[]` | — | Available dropdown options. |
| `value` | `string` | — | Initial/fallback value (takes precedence over defaultValue). |
| `defaultValue` | `string` | — | Initially selected value. |
| `placeholder` | `string` | — | Optional empty-value placeholder option. |
| `helpText` | `string` | — | Helper caption below select. |
| `required` | `boolean` | `false` | Require a selection. |
| `disabled` | `boolean` | `false` | Disable select interaction. |
| `onChangeAction` | `Action \| Action[]` | — | Optional action triggered on change. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Select",
  "props": {
    "id": "sampleSelect",
    "label": "Mode",
    "defaultValue": "balanced",
    "options": [
      {
        "label": "Eco",
        "value": "eco"
      },
      {
        "label": "Balanced",
        "value": "balanced"
      },
      {
        "label": "Performance",
        "value": "performance"
      }
    ]
  }
}
```

### `Slider`

Range control bound to formState as a number, displaying the current value and optional unit.

_Form-bound (`id` / `name`) · Actions: `onChangeAction`_

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `id` | `string` | — | Unique formState key. |
| `name` | `string` | — | Fallback formState key. |
| `label` | `string` | — | Visible field label. |
| `ariaLabel` | `string` | — | Accessible label when visible label is omitted. |
| `min` | `number` | `0` | Minimum numeric bound. |
| `max` | `number` | `100` | Maximum numeric bound. |
| `step` | `number` | `1` | Step increment. |
| `value` | `number` | — | Initial/fallback numeric value (takes precedence over defaultValue). |
| `defaultValue` | `number` | — | Initial numeric value. |
| `unit` | `string` | `""` | Optional unit suffix shown beside the value (e.g. % or ms). |
| `required` | `boolean` | `false` | Require a value before submission. |
| `helpText` | `string` | — | Helper caption. |
| `disabled` | `boolean` | `false` | Disable slider interaction. |
| `onChangeAction` | `Action \| Action[]` | — | Optional action triggered on change. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Slider",
  "props": {
    "id": "sampleSlider",
    "label": "Threshold",
    "min": 0,
    "max": 100,
    "step": 5,
    "defaultValue": 50,
    "unit": "%"
  }
}
```

### `Switch`

Accessible toggle switch stored as a boolean in formState.

_Form-bound (`id` / `name`) · Actions: `onChangeAction`_

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `id` | `string` | — | Unique formState key. |
| `name` | `string` | — | Fallback formState key. |
| `label` | `string` | — | Visible toggle label. |
| `ariaLabel` | `string` | — | Accessible label when visible label is omitted. |
| `checked` | `boolean` | — | Initial/fallback checked state (takes precedence over defaultChecked). |
| `defaultChecked` | `boolean` | `false` | Initial toggle state. |
| `value` | `boolean` | — | Alias for initial toggle state. |
| `required` | `boolean` | `false` | Require toggle to be enabled. |
| `helpText` | `string` | — | Helper caption. |
| `disabled` | `boolean` | `false` | Disable toggle interaction. |
| `onChangeAction` | `Action \| Action[]` | — | Optional action triggered on change. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Switch",
  "props": {
    "id": "sampleSwitch",
    "label": "Enable feature",
    "defaultChecked": true
  }
}
```

### `Checkbox`

Standard checkbox stored as a boolean in formState.

_Form-bound (`id` / `name`) · Actions: `onChangeAction`_

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `id` | `string` | — | Unique formState key. |
| `name` | `string` | — | Fallback formState key. |
| `label` | `string` | — | Visible checkbox label. |
| `ariaLabel` | `string` | — | Accessible label when visible label is omitted. |
| `checked` | `boolean` | — | Initial/fallback checked state (takes precedence over defaultChecked). |
| `defaultChecked` | `boolean` | `false` | Initial checkbox state. |
| `value` | `boolean` | — | Alias for initial checkbox state. |
| `required` | `boolean` | `false` | Require checkbox to be checked. |
| `helpText` | `string` | — | Helper caption. |
| `disabled` | `boolean` | `false` | Disable checkbox interaction. |
| `onChangeAction` | `Action \| Action[]` | — | Optional action triggered on change. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Checkbox",
  "props": {
    "id": "sampleCheckbox",
    "label": "Include archived items",
    "defaultChecked": false
  }
}
```

### `FileUpload`

Stores a File (or File[] when multiple is true) in formState; api_call with includeFormState automatically submits multipart FormData.

_Form-bound (`id` / `name`) · Actions: `onChangeAction`_

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `id` | `string` | — | Unique formState key. |
| `name` | `string` | — | Fallback formState key. |
| `label` | `string` | — | Visible field label. |
| `ariaLabel` | `string` | — | Accessible label when visible label is omitted. |
| `accept` | `string` | — | Comma-separated file extensions or MIME types. |
| `multiple` | `boolean` | `false` | Allow selecting multiple files. |
| `dropzone` | `boolean` | `false` | Render as a rich drag-and-drop FileUploadDropzone. |
| `title` | `string` | — | Dropzone headline (implicitly enables dropzone mode). |
| `description` | `string` | — | Dropzone helper text (implicitly enables dropzone mode). |
| `buttonLabel` | `string` | — | Dropzone browse button label. |
| `required` | `boolean` | `false` | Require at least one selected file. |
| `helpText` | `string` | — | Helper caption. |
| `disabled` | `boolean` | `false` | Disable file selection. |
| `onChangeAction` | `Action \| Action[]` | — | Optional action triggered when file selection changes. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "FileUpload",
  "props": {
    "id": "sampleUpload",
    "label": "Upload Archive",
    "accept": ".zip,.mcpack",
    "dropzone": true,
    "title": "Drop a plugin archive here"
  }
}
```

## Display Components

### `Text`

Renders semantic headings (h1-h4), body paragraphs, muted text, or small captions.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `content` * | `string` | — | Text content. |
| `variant` | `h1` \| `h2` \| `h3` \| `h4` \| `body` \| `muted` \| `caption` | `"body"` | Typography style and semantic tag. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Text",
  "props": {
    "variant": "body",
    "content": "Informational text displayed on the plugin page."
  }
}
```

### `Label`

Associates a visible label with an input by htmlFor.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `content` * | `string` | — |  |
| `htmlFor` | `string` | — | Target input id. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Label",
  "props": {
    "content": "Field Label",
    "htmlFor": "sampleInput"
  }
}
```

### `Badge`

Small colored badge for tags, counts, or status labels.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `content` * | `string` | — |  |
| `variant` | `primary` \| `secondary` \| `success` \| `danger` \| `warning` \| `info` \| `dark` | `"primary"` |  |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Badge",
  "props": {
    "content": "Active",
    "variant": "success"
  }
}
```

### `TagList`

Renders an array of string tags or { label, variant } objects as a horizontal pill list.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `tags` * | `(string \| { label, variant? })[]` | — | Tags to display. |
| `variant` | `primary` \| `secondary` \| `success` \| `danger` \| `warning` \| `info` \| `dark` | `"secondary"` | Default badge variant for string tags. |
| `emptyText` | `string` | — | Optional fallback text when tags is empty. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "TagList",
  "props": {
    "tags": [
      {
        "label": "Bedrock",
        "variant": "primary"
      },
      {
        "label": "Auto-Backup",
        "variant": "success"
      },
      "Plugin"
    ]
  }
}
```

### `CopyField`

Ideal for displaying tokens, invite codes, connection URLs, or CLI snippets with one-click clipboard copy.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `label` | `string` | — | Visible label. |
| `value` * | `string` | — | Read-only string value to display and copy. |
| `secret` | `boolean` | `false` | Mask the value by default with a Show/Hide toggle. |
| `helpText` | `string` | — | Optional helper caption. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "CopyField",
  "props": {
    "label": "Webhook Endpoint",
    "value": "https://example.local/api/plugins/demo/hook",
    "helpText": "Click Copy to place this URL on your clipboard."
  }
}
```

### `CodeBlock`

Displays formatted text, commands, or JSON with a header copy button.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `content` * | `string` | — |  |
| `title` | `string` | — | Optional header label. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "CodeBlock",
  "props": {
    "title": "CLI Example",
    "content": "bsm plugin reload demo"
  }
}
```

### `Image`

Renders an image after validating src against unsafe schemes; renders a fallback notice if blocked.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `src` * | `string` | — | Safe image URL. |
| `alt` | `string` | `""` | Accessible alternate text. |
| `width` | `number \| string` | — |  |
| `height` | `number \| string` | — |  |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Image",
  "props": {
    "src": "/app/image/icon/web-app-manifest-192x192.png",
    "alt": "Plugin illustration",
    "width": 96
  }
}
```

### `iframe`

Embeds an external or plugin HTML view in a sandboxed iframe without allow-same-origin.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `src` * | `string` | — | Safe frame URL. |
| `title` | `string` | `"Plugin content"` | Accessible iframe title. |
| `height` | `string \| number` | `"400px"` |  |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "iframe",
  "props": {
    "src": "https://example.com",
    "title": "Embedded plugin preview",
    "height": "240px"
  }
}
```

### `Link`

Uses React Router for internal /app/* paths when target is _self, and safe rel='noopener noreferrer' anchors for external URLs.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `href` * | `string` | — | Target internal or external URL. |
| `label` * | `string` | — | Visible link text. |
| `ariaLabel` | `string` | — | Optional accessible label override (useful for icon links). |
| `target` | `_self` \| `_blank` | `"_self"` | Browser navigation target. |
| `icon` | `string` | — | Optional icon name. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Link",
  "props": {
    "href": "/app/plugins",
    "label": "Manage Plugins"
  }
}
```

### `LogViewer`

Displays bounded log lines (up to 1,000), pauses auto-scroll when the user scrolls up, and optionally streams live frames from socketTopic.

_WebSocket streaming (`socketTopic`)_

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `lines` | `string[]` | — | Initial log lines. |
| `height` | `number \| string` | `200` | Viewer height in pixels or CSS length. |
| `ariaLabel` | `string` | — | Accessible label for the log output region. |
| `socketTopic` | `string` | — | Optional WebSocket topic (supports {server}) to stream live log lines. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "LogViewer",
  "props": {
    "height": 160,
    "lines": [
      "[INFO] Plugin initialized",
      "[INFO] Waiting for events…"
    ]
  }
}
```

### `StatCard`

Displays a key metric value, icon, optional subtitle, trend arrow/label, and optional live updates via socketTopic + dataKey.

_WebSocket streaming (`socketTopic`)_

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `label` * | `string` | — |  |
| `value` * | `string \| number` | — |  |
| `subtitle` | `string` | — |  |
| `icon` | `string` | — |  |
| `trend` | `up` \| `down` \| `neutral` | — |  |
| `trendLabel` | `string` | — |  |
| `socketTopic` | `string` | — | Optional WebSocket topic for live updates. |
| `dataKey` | `string` | — | Optional dot-separated path into WebSocket message.data (omit for direct scalar values). |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "StatCard",
  "props": {
    "label": "Active Players",
    "value": 12,
    "subtitle": "Peak today: 18",
    "icon": "Users",
    "trend": "up",
    "trendLabel": "+3"
  }
}
```

### `StatusIndicator`

Displays a colored status indicator dot next to status text.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `status` * | `running` \| `stopped` \| `warning` | — |  |
| `text` * | `string` | — |  |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "StatusIndicator",
  "props": {
    "status": "running",
    "text": "Connected"
  }
}
```

### `ProgressBar`

Displays percentage progress using theme tokens with optional label and severity variant.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `value` | `number` | `0` |  |
| `max` | `number` | `100` |  |
| `label` | `string` | — |  |
| `ariaLabel` | `string` | — |  |
| `showLabel` | `boolean` | `true` |  |
| `variant` | `primary` \| `success` \| `warning` \| `danger` \| `info` | `"primary"` |  |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "ProgressBar",
  "props": {
    "label": "Backup Progress",
    "value": 65,
    "max": 100,
    "variant": "primary"
  }
}
```

### `Alert`

Semantic status or alert callout box with automatic default icon and ARIA role.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `title` | `string` | — |  |
| `message` | `string` | — |  |
| `variant` | `info` \| `success` \| `warning` \| `danger` \| `error` | `"info"` |  |
| `icon` | `string` | — |  |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Alert",
  "props": {
    "variant": "info",
    "title": "Notice",
    "message": "Everything is configured properly."
  }
}
```

### `Table`

Renders tabular data with mobile card labels, empty state message, and recursive rendering for component cells (Badges, Buttons, Links).

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `headers` * | `string[]` | — | Column header labels. |
| `rows` * | `(string \| number \| ComponentNode)[][]` | — | 2D array of cell primitives or nested component nodes. |
| `caption` | `string` | — | Optional accessible table caption. |
| `ariaLabel` | `string` | — | Optional accessible label for the table. |
| `responsive` | `boolean` | `true` | Enable mobile card layout with column labels. |
| `emptyMessage` | `string` | `"No data available."` | Fallback message when rows is empty. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Table",
  "props": {
    "headers": [
      "Name",
      "Status"
    ],
    "rows": [
      [
        "Survival",
        {
          "type": "Badge",
          "props": {
            "content": "Running",
            "variant": "success"
          }
        }
      ],
      [
        "Creative",
        {
          "type": "Badge",
          "props": {
            "content": "Stopped",
            "variant": "secondary"
          }
        }
      ]
    ]
  }
}
```

### `KeyValueList`

Displays structured key/value pairs using a semantic description list (`<dl>`).

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `items` | `{ label: string, value: string, monospace?: boolean }[]` | — | Ordered list of key/value entries. |
| `entries` | `object` | — | Alternative plain key/value object. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "KeyValueList",
  "props": {
    "items": [
      {
        "label": "Version",
        "value": "1.21.44",
        "monospace": true
      },
      {
        "label": "Region",
        "value": "us-west-2"
      }
    ]
  }
}
```

### `EmptyState`

Displays an icon, heading, description, and optional child actions when a dataset has no entries.

_Accepts children_

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `icon` | `string` | `"Info"` |  |
| `title` | `string` | — |  |
| `description` | `string` | — |  |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "EmptyState",
  "props": {
    "icon": "Archive",
    "title": "No records yet",
    "description": "Run an action or create an entry to see it listed here."
  }
}
```

### `Icon`

Renders a prototype-safe icon by name (falls back to Info).

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `name` * | `string` | — |  |
| `size` | `number` | `20` |  |
| `ariaLabel` | `string` | — |  |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Icon",
  "props": {
    "name": "Server",
    "size": 20,
    "ariaLabel": "Server"
  }
}
```

### `Chart`

Powered by Recharts (loaded on demand) with bounded rolling history when connected to socketTopic.

_WebSocket streaming (`socketTopic`)_

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `type` | `line` \| `bar` \| `area` \| `pie` | `"line"` |  |
| `data` | `object[]` | — | Array of data point objects (pie slices may include an optional per-slice color). |
| `xAxisKey` | `string` | `"name"` | Category axis field key (alias: xAxis). |
| `xAxis` | `string` | — | Legacy alias for xAxisKey. |
| `series` | `{ dataKey: string, name?: string, color?: string }[]` | — | Series definitions for line, bar, and area charts. |
| `dataKey` | `string` | `"value"` | Pie value key (alias: valueKey). |
| `valueKey` | `string` | — | Alias for pie dataKey. |
| `nameKey` | `string` | `"name"` | Pie label key. |
| `showLegend` | `boolean` | `false` | Display a Recharts legend. |
| `layout` | `horizontal` \| `vertical` | `"horizontal"` | Cartesian chart orientation. |
| `height` | `number` | `300` | Chart height in pixels. |
| `ariaLabel` | `string` | — | Accessible description of the chart for screen readers. |
| `colors` | `string[]` | — | Custom series/slice CSS colors. |
| `emptyMessage` | `string` | `"No chart data available."` | Fallback message when data is empty. |
| `socketTopic` | `string` | — | Optional WebSocket topic for live points. |
| `updateMode` | `append` \| `replace` | `"append"` | How incoming stream frames update data. |
| `maxPoints` | `number` | `20` | Maximum rolling points kept in memory. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Chart",
  "props": {
    "type": "line",
    "xAxisKey": "time",
    "series": [
      {
        "dataKey": "tps",
        "name": "TPS"
      }
    ],
    "data": [
      {
        "time": "10:00",
        "tps": 19.8
      },
      {
        "time": "10:05",
        "tps": 19.6
      },
      {
        "time": "10:10",
        "tps": 20
      }
    ]
  }
}
```

## Actions Components

### `Button`

Executes onClickAction (single Action or Action[] chain), automatically showing busy state while API/download mutations are pending.

_Actions: `onClickAction`_

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `label` * | `string` | — | Visible button text. |
| `ariaLabel` | `string` | — | Accessible label override (recommended for icon-only buttons). |
| `variant` | `primary` \| `secondary` \| `danger` \| `success` \| `warning` | `"primary"` | Visual button style. |
| `icon` | `string` | — | Optional leading icon name. |
| `compact` | `boolean` | `false` | Use compact button sizing. |
| `disabled` | `boolean` | `false` | Disable button interaction. |
| `onClickAction` | `Action \| Action[]` | — | Action or sequential array of actions executed on click. |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "Button",
  "props": {
    "label": "Save Changes",
    "variant": "primary",
    "icon": "Save",
    "onClickAction": {
      "type": "api_call",
      "method": "POST",
      "endpoint": "/api/plugins/demo/save",
      "includeFormState": true
    }
  }
}
```

### `FileDownload`

Downloads a file from a validated same-origin endpoint with a Download icon and busy feedback.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `label` | `string` | `"Download"` |  |
| `endpoint` * | `string` | — | Safe same-origin file download endpoint. |
| `filename` | `string` | `"download"` | Suggested downloaded filename. |
| `variant` | `primary` \| `secondary` \| `danger` \| `success` \| `warning` | `"primary"` |  |
| `compact` | `boolean` | `false` |  |
| `disabled` | `boolean` | `false` |  |
| `className` | `string` | — | Optional extra CSS class names. |

```json
{
  "type": "FileDownload",
  "props": {
    "label": "Export Report",
    "endpoint": "/api/plugins/demo/export",
    "filename": "report.json",
    "variant": "secondary"
  }
}
```

## Available Icons

Icon names are matched case-sensitively against the curated Lucide icon set (unknown names fall back to `Info`).

`Activity`, `AlertCircle`, `AlertTriangle`, `Archive`, `ArrowDown`, `ArrowUp`, `BarChart3`, `Check`, `CheckCircle2`, `ChevronDown`, `ChevronUp`, `Clock`, `Copy`, `Cpu`, `Database`, `Download`, `Edit`, `ExternalLink`, `Eye`, `EyeOff`, `FileText`, `Filter`, `Folder`, `HelpCircle`, `Info`, `Lock`, `Play`, `Plus`, `RefreshCw`, `RotateCcw`, `Save`, `Search`, `Server`, `Settings`, `Shield`, `Square`, `Tag`, `Terminal`, `Trash2`, `Unlock`, `Upload`, `Users`, `Wrench`, `X`
