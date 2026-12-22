# @mschaeffler/node-red-prediction

A Node Red node .

![image of example flow](https://github.com/m-schaeffler/node-red-my-nodes/raw/main/node-red-prediction/examples/matrix.png)

## Install

```
$ npm install @mschaeffler/node-red-prediction
```

## predictionMatrix Node

This node .

### Input

|msg.    | type   | description                       |
|:-------|:-------|:----------------------------------|
|payload | object | data from Shelly script|
|resync  | boolean| if set to yes, allow all packed ids; to resync after some issue|

### Output

|msg.    | type   | description                       |
|:-------|:-------|:----------------------------------|
|topic   | string | `State-Prefix` + name of the device|
|payload | object | decoded state data|

### Parameters

|config       | type   | description                       |
|:------------|:-------|:----------------------------------|
|Devices      | object | configuration of the BT-Home devices |
|counter is time|Boolean| the counter in encrypted messages is checked again the actual time |
|Status-Prefix| string | prefix for the topic for state output |
|Event-Prefix | string | prefix for the topic for event output |
|Context-Variable| string | name of the variable in flow context storage |
|Contextstore | string | context store to be used |
|battery is state|Boolean| battery level is included in state message.|
|mjotion is state|Boolean| motion is a state, not an event.|

## Example Flow

[example flow](https://github.com/m-schaeffler/node-red-my-nodes/raw/main/node-red-prediction/examples/matrix.json)

## Author

[Mathias Schäffler](https://github.com/m-schaeffler)

## License

LGPL-2.1
