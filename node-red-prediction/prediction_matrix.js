module.exports = function(RED) {

    function PredictionMatrixNode(config) {
        RED.nodes.createNode(this,config);
        var node    = this;
        var context = this.context();
        this.topic          = config.topic ?? "";
        this.predConfig     = RED.nodes.getNode( config.predConfig );
        this.valueDefault   = Number( config.valueDefault ?? 90 );
        this.valueTrigger   = Number( config.valueTrigger ?? 40 );
        this.valueThreshold = Number( config.valueThreshold ?? 140 );
        this.dayFactor      = Number( config.dayFactor ?? 0.98 );
        this.blockingTime   = Number( config.blockingTime ?? 60 ) * 1000;
        this.contextStore   = config.contextStore ?? "none";
        resetData();
        this.timBlocking = null;
        node.status( "" );
        if( node.contextStore !== "none" )
        {
            context.get( "data", node.contextStore, function(err,value)
            {
                if( err )
                {
                    node.error( err );
                }
                else
                {
                    //console.log( "context read", value );
                    if( value !== undefined )
                    {
                        let help = true;
                        for( const m in value.matrices )
                        {
                            for( const d of value.matrices[m] )
                            {
                                help &&= d.length == node.predConfig.hourParts*24;
                            }
                        }
                        if( help )
                        {
                            node.data = value;
                        }
                    }
                }
            } );
        }
        setTimeout( function() { node.receive({ topic: "init" }); }, 250 );

        function resetData()
        {
            node.data = { mode:null, triggered:false, extBlock:false, matrices:{} };
        }

        function setBlocked(value)
        {
            console.log("setBlocked",value);
            if( value && node.blockingTime > 0 )
            {
                if( ! node.timBlocking )
                {
                    node.timBlocking = setTimeout( function(){node.timBlocking = null}, node.blockingTime );
                }
            }
            else
            {
                if( node.timBlocking )
                {
                    clearTimeout( node.timBlocking );
                    node.timBlocking = null;
                }
            }
        }

        node.on('input', function(msg,send,done) {
            console.log(msg.topic);
            if( msg.payload === null || typeof msg.payload == "string" )
            {
                node.data.mode = msg.payload;
            }
            if( node.data.mode )
            {
                const {day,time} = node.predConfig.getDayTime();

                let matrix = node.data.matrices[node.data.mode];
                if( matrix === undefined )
                {
                    const hourParts = node.predConfig.hourParts;
                    node.data.matrices[node.data.mode] = matrix = Array(
                        Array( hourParts * 24 ).fill( node.valueDefault ),
                        Array( hourParts * 24 ).fill( node.valueDefault ),
                        Array( hourParts * 24 ).fill( node.valueDefault ),
                        Array( hourParts * 24 ).fill( node.valueDefault ),
                        Array( hourParts * 24 ).fill( node.valueDefault ),
                        Array( hourParts * 24 ).fill( node.valueDefault ),
                        Array( hourParts * 24 ).fill( node.valueDefault )
                    );
                }

                let color = "gray";
                switch( msg.topic )
                {
                    case "init":
                    case "setMode":
                        setBlocked( false );
                        break;
                    case "reset":
                        resetData();
                        break;
                    case "cyclic":
                        if( matrix[day][time] > node.valueThreshold && ! ( node.timBlocking || node.data.extBlock ) )
                        {
                            color = "green";
                            send( {
                                topic:   node.topic ||  node.data.mode,
                                payload: true
                            } );
                            setBlocked( true );
                        }
                        node.data.triggered = false;
                        break;
                    case "newDay":
                        for( const t in matrix[day] )
                        {
                            matrix[day][t] = Math.floor( matrix[day][t] * node.dayFactor );
                        }
                        break;
                    case "trigger":
                        if( ! ( node.timBlocking || node.data.triggered || node.data.extBlock ) )
                        {
                            node.data.triggered = true;
                            if( matrix[day][time] < 255 )
                            {
                                matrix[day][time] += node.valueTrigger;
                            }
                            setBlocked( true );
                        }
                        break;
                    case "block":
                        node.data.extBlock = Boolean( msg.payload );
                        break;
                    default:
                        node.error( "unknown command: "+msg.topic );
                }

                if( node.contextStore != "none" )
                {
                    context.set( "data", node.data, node.contextStore );
                }
                node.status({ fill: color, shape: "dot", text: matrix[day][time] });
            }
            else
            {
                node.status({ fill: "red", shape: "dot", text: "no mode" });
            }
            done();
        });

        node.on('close', function() {
            clearInterval( node.timBlocking );
        });
    }

    RED.nodes.registerType( "predictionMatrix", PredictionMatrixNode );
}
